import { describe, it, expect } from "vitest";
import { parseBankNotification } from "../notification-parser";

describe("parseBankNotification", () => {
  it("1. mem-parse notifikasi pembayaran QRIS GoPay", () => {
    const res = parseBankNotification({
      app: "GoPay",
      title: "Pembayaran Berhasil",
      body: "Pembayaran QRIS sebesar Rp25.000 ke Kopi Kenangan berhasil.",
    });

    expect(res.shouldRecord).toBe(true);
    expect(res.type).toBe("expense");
    expect(res.amount).toBe(25000);
    expect(res.walletHint).toBe("GoPay");
    expect(res.categoryHint).toBe("Makan & Minum");
    expect(res.note).toBe("Kopi Kenangan");
  });

  it("2. mem-parse notifikasi transfer masuk myBCA sebagai pemasukan", () => {
    const res = parseBankNotification({
      app: "myBCA",
      title: "Transfer Masuk",
      body: "Transfer masuk sebesar Rp 500.000,00 dari IBU berhasil.",
    });

    expect(res.shouldRecord).toBe(true);
    expect(res.type).toBe("income");
    expect(res.amount).toBe(500000);
    expect(res.walletHint).toBe("BCA");
    expect(res.categoryHint).toBe("Sedekah");
    expect(res.note).toBe("IBU");
  });

  it("3. mem-parse notifikasi belanja ShopeePay di Indomaret", () => {
    const res = parseBankNotification({
      app: "ShopeePay",
      title: "Transaksi Berhasil",
      body: "Pembayaran ShopeePay Rp 47.500 di Indomaret berhasil.",
    });

    expect(res.shouldRecord).toBe(true);
    expect(res.type).toBe("expense");
    expect(res.amount).toBe(47500);
    expect(res.walletHint).toBe("ShopeePay");
    expect(res.categoryHint).toBe("Belanja");
    expect(res.note).toBe("Indomaret");
  });

  it("4. mengabaikan notifikasi OTP dan promo agar tidak mengotori transaksi", () => {
    const otp = parseBankNotification({
      app: "DANA",
      title: "Kode OTP",
      body: "Jangan berikan kode verifikasi 123456 kepada siapa pun. Rp 50.000.",
    });
    expect(otp.shouldRecord).toBe(false);

    const promo = parseBankNotification({
      app: "GoPay",
      title: "Promo Cashback",
      body: "Dapatkan cashback hingga Rp 50.000 dengan voucher ini!",
    });
    expect(promo.shouldRecord).toBe(false);
  });
});
