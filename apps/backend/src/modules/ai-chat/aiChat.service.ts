import { RabStatus } from "@rab/shared-types";
import { loadEnvironment } from "../../config/environment.js";
import { AppError } from "../../utils/AppError.js";
import { projectRepository } from "../projects/projects.repository.js";
import { rabDocumentRepository, rabItemRepository } from "../rab/rab.repository.js";

export interface AiChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface AiChatRequest {
  messages: AiChatMessage[];
  projectId?: string;
}

export interface AiChatReply {
  reply: string;
  model: string;
}

const BASE_SYSTEM_PROMPT = `Anda adalah Asisten AI RAB profesional di dalam RAB Management System.
Tugas Anda membantu tim teknik, pengadaan, dan operasional kantor menyusun, menghitung, dan memeriksa Rencana Anggaran Biaya (RAB) secara cepat, akurat, dan praktis dalam bahasa Indonesia korporat yang lugas.

Pedoman penting:
- Pahami struktur RAB per divisi pekerjaan (mis. Pekerjaan Lantai, Pengecatan, Elektrikal, Pengadaan).
- Pahami perbedaan Barang/Material, Peralatan, Upah Harian (OH = Jumlah Orang × Jumlah Hari), dan Jasa/Borongan (per m2, titik, unit, paket). Ingatkan agar tidak terjadi double counting antara bahan + upah OH dengan jasa borongan.
- Bantu konversi satuan praktis di lapangan (mis. vinyl 30×30 cm = 0,09 m²/buah → 100 m² ≈ 1.112 buah; daya sebar cat tembok ±4–5 m²/kg untuk 2 lapis).
- Jangan mengarang harga acuan resmi Pemda. Jika pengguna meminta harga resmi DKI Jakarta (Bangun Jakarta 2026) atau SSH Bodetabek (JDIH BPK RI), arahkan untuk memilih langsung dari tab "Acuan Resmi (DKI & Bodetabek)" di modal Tambah Item atau menu Master Harga.
- Jawab ringkas, terstruktur (gunakan poin/tabel jika membantu), langsung ke inti tanpa basa-basi.`;

async function buildProjectContext(projectId?: string): Promise<string | null> {
  if (!projectId) return null;
  try {
    const project = await projectRepository.findById(projectId);
    if (!project) return null;

    const rabDocs = await rabDocumentRepository.findByProjectId(projectId);
    const activeDocs = rabDocs.filter(
      (r) => r.status !== RabStatus.ARCHIVED && r.status !== RabStatus.REVISION,
    );
    const primaryRab =
      activeDocs.find((r) => r.status === RabStatus.FINAL) ??
      [...activeDocs].sort((a, b) => b.version - a.version)[0] ??
      rabDocs[0];

    if (!primaryRab) {
      return `Konteks RAB yang sedang dibuka pengguna:
- Kode & Nama: ${project.code} — ${project.name}
- Lokasi: ${project.location}
- Status: Belum memiliki item RAB.`;
    }

    const items = await rabItemRepository.findByRabId(primaryRab.id);
    const previewLines = items
      .slice(0, 25)
      .map(
        (it, idx) =>
          `${idx + 1}. [${it.sectionName}] ${it.name} — ${it.volume} ${it.unitSnapshot} @ Rp ${Math.round(it.unitPriceSnapshot).toLocaleString("id-ID")} = Rp ${Math.round(it.subtotal).toLocaleString("id-ID")}`,
      )
      .join("\n");

    return `Konteks RAB yang sedang dibuka pengguna (read-only):
- Kode & Nama: ${project.code} — ${project.name}
- Lokasi: ${project.location}
- Dokumen RAB: ${primaryRab.documentNumber} (Total ${items.length} item, Estimasi Grand Total: Rp ${Math.round(primaryRab.grandTotal).toLocaleString("id-ID")})
- Daftar Item${items.length > 25 ? " (25 item pertama)" : ""}:
${previewLines}`;
  } catch {
    return null;
  }
}

export class AiChatService {
  getStatus(): { configured: boolean; model: string } {
    const env = loadEnvironment();
    return {
      configured: Boolean(env.OPENAI_API_KEY),
      model: env.OPENAI_MODEL,
    };
  }

  async sendMessage(input: AiChatRequest): Promise<AiChatReply> {
    const env = loadEnvironment();
    if (!env.OPENAI_API_KEY) {
      throw new AppError(
        "OPENAI_API_KEY belum dikonfigurasi pada server. Tambahkan OPENAI_API_KEY di environment variable server.",
        503,
        "AI_NOT_CONFIGURED",
      );
    }

    const projectContext = await buildProjectContext(input.projectId);
    const systemPrompt = projectContext
      ? `${BASE_SYSTEM_PROMPT}\n\n${projectContext}`
      : BASE_SYSTEM_PROMPT;

    const recentMessages = input.messages.slice(-16);

    let response: Response;
    try {
      response = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${env.OPENAI_API_KEY}`,
        },
        body: JSON.stringify({
          model: env.OPENAI_MODEL,
          temperature: 0.3,
          max_tokens: 900,
          messages: [
            { role: "system", content: systemPrompt },
            ...recentMessages.map((m) => ({ role: m.role, content: m.content })),
          ],
        }),
        signal: AbortSignal.timeout(30_000),
      });
    } catch {
      throw new AppError(
        "Gagal menghubungi server OpenAI. Periksa koneksi internet server lalu coba lagi.",
        502,
        "AI_UPSTREAM_UNREACHABLE",
      );
    }

    const json = (await response.json().catch(() => ({}))) as {
      choices?: Array<{ message?: { content?: string } }>;
      error?: { message?: string; code?: string };
    };

    if (!response.ok) {
      if (response.status === 401) {
        throw new AppError(
          "API Key OpenAI tidak valid atau sudah dicabut. Periksa OPENAI_API_KEY di konfigurasi server.",
          502,
          "AI_AUTH_ERROR",
        );
      }
      if (response.status === 429) {
        throw new AppError(
          "Batas kuota atau rate limit OpenAI tercapai. Periksa saldo/billing akun OpenAI Anda.",
          429,
          "AI_RATE_LIMIT",
        );
      }
      throw new AppError(
        json.error?.message || "Permintaan ke OpenAI gagal diproses.",
        502,
        "AI_UPSTREAM_ERROR",
      );
    }

    const reply = json.choices?.[0]?.message?.content?.trim();
    if (!reply) {
      throw new AppError("OpenAI tidak mengembalikan jawaban.", 502, "AI_EMPTY_RESPONSE");
    }

    return {
      reply,
      model: env.OPENAI_MODEL,
    };
  }
}

export const aiChatService = new AiChatService();
