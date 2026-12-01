import { useEffect, useState } from "react";
import { sendPasswordResetEmail } from "firebase/auth";
import { toast } from "sonner";
import { z } from "zod";
import { getFirebaseClientAuth, isFirebaseClientConfigured } from "@/services/firebase";
import { FormField } from "@/components/shared/FormField";
import { SectionCard } from "@/components/shared/SectionCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal, ModalFooter } from "@/components/ui/modal";

interface ForgotPasswordModalProps {
  open: boolean;
  initialEmail: string;
  onClose: () => void;
}

const resetEmailSchema = z.string().trim().email("Masukkan alamat email administrator yang valid");

export function ForgotPasswordModal({ open, initialEmail, onClose }: ForgotPasswordModalProps) {
  const [email, setEmail] = useState(initialEmail);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (open) {
      setEmail(initialEmail);
    }
  }, [open, initialEmail]);

  const handleSendReset = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = resetEmailSchema.safeParse(email);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Email tidak valid");
      return;
    }

    if (!isFirebaseClientConfigured()) {
      toast.error("Konfigurasi Firebase Client belum diatur pada environment.");
      return;
    }

    setSending(true);
    try {
      const auth = getFirebaseClientAuth();
      await sendPasswordResetEmail(auth, parsed.data);
      toast.success("Tautan reset password telah dikirim jika email terdaftar.");
      onClose();
    } catch {
      toast.error("Gagal mengirim email reset password. Hubungi administrator IT internal.");
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Reset Password Administrator"
      description="Tautan reset password akan dikirim melalui Firebase Authentication ke email administrator yang terdaftar."
      maxWidthClassName="max-w-md"
      footer={
        <ModalFooter className="px-0 py-0 border-0 bg-transparent">
          <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={sending}>
            Batal
          </Button>
          <Button type="submit" form="forgot-password-form" size="sm" disabled={sending}>
            {sending ? "Mengirim..." : "Kirim Tautan"}
          </Button>
        </ModalFooter>
      }
    >
      <form id="forgot-password-form" onSubmit={handleSendReset}>
        <SectionCard
          badge="A"
          title="Verifikasi Email Akun"
          subtitle="Masukkan email administrator aktif untuk menerima instruksi pemulihan"
        >
          <FormField label="Email Administrator" htmlFor="reset-email-input" required>
            <Input
              id="reset-email-input"
              type="email"
              placeholder="admin@perusahaan.co.id"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </FormField>
        </SectionCard>
      </form>
    </Modal>
  );
}
