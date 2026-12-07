"use client";

import { BrowserQRCodeReader } from "@zxing/browser";
import Image from "next/image";
import QRCode from "qrcode";
import { useEffect, useRef, useState } from "react";
import { Camera, CameraOff, QrCode, Upload } from "lucide-react";
import { createDemoQrPayload, parseDemoQrPayload, type DemoQrPayment } from "@/lib/demo-qr";
import { formatINR, validateUPI } from "@/lib/demo-bank";

export default function DemoQrTools({ initialUpiId, initialRecipient, initialAmount, onScanned }: {
  initialUpiId: string;
  initialRecipient: string;
  initialAmount: string;
  onScanned: (payment: DemoQrPayment) => void;
}) {
  const [tab, setTab] = useState<"scan" | "create">("scan");
  const [upiId, setUpiId] = useState(initialUpiId);
  const [recipient, setRecipient] = useState(initialRecipient);
  const [amount, setAmount] = useState(initialAmount);
  const [imageUrl, setImageUrl] = useState("");
  const [payloadText, setPayloadText] = useState("");
  const [scanError, setScanError] = useState("");
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [cameraBusy, setCameraBusy] = useState(false);
  const controlsRef = useRef<{ stop: () => void } | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => () => controlsRef.current?.stop(), []);
  useEffect(() => () => { if (imageUrl) URL.revokeObjectURL(imageUrl); }, [imageUrl]);

  function acceptPayload(payload: string) {
    const payment = parseDemoQrPayload(payload);
    if (!payment) {
      setScanError("This is not a valid Bankify demo QR. Real UPI QR codes are not supported.");
      return;
    }
    setScanError("");
    onScanned(payment);
  }

  async function generateQr(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setScanError("");
    if (!validateUPI(upiId)) { setScanError("Enter a valid demo UPI ID."); return; }
    const amountPaise = amount.trim() ? Math.round(Number(amount) * 100) : undefined;
    if (amount.trim() && (!Number.isSafeInteger(amountPaise) || Number(amount) <= 0)) { setScanError("Enter a valid amount in rupees."); return; }
    try {
      const payload = createDemoQrPayload({ upiId, recipient, ...(amountPaise === undefined ? {} : { amountPaise }) });
      setPayloadText(payload);
      setQrDataUrl(await QRCode.toDataURL(payload, { width: 260, margin: 2, errorCorrectionLevel: "M", color: { dark: "#111827", light: "#ffffff" } }));
    } catch (error) { setScanError(error instanceof Error ? error.message : "Could not create a demo QR."); }
  }

  async function startCamera() {
    setScanError("");
    setCameraBusy(true);
    try {
      const reader = new BrowserQRCodeReader();
      controlsRef.current = await reader.decodeFromVideoDevice(undefined, videoRef.current!, (result) => {
        if (!result) return;
        controlsRef.current?.stop();
        setCameraBusy(false);
        acceptPayload(result.getText());
      });
    } catch {
      controlsRef.current?.stop();
      setCameraBusy(false);
      setScanError("Camera access is unavailable. Upload a QR image or paste a Bankify demo QR payload instead.");
    }
  }

  async function readImage(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 5 * 1024 * 1024) { setScanError("Choose an image under 5 MB."); return; }
    const url = URL.createObjectURL(file);
    setImageUrl((previous) => { if (previous) URL.revokeObjectURL(previous); return url; });
    setScanError("");
    try {
      const reader = new BrowserQRCodeReader();
      const result = await reader.decodeFromImageUrl(url);
      acceptPayload(result.getText());
    } catch { setScanError("No readable Bankify demo QR was found in that image."); }
  }

  return <section className="demo-qr-tools" aria-label="Demo QR payment tools">
    <div className="demo-qr-tabs" role="tablist" aria-label="QR action">
      <button type="button" role="tab" aria-selected={tab === "scan"} className={tab === "scan" ? "active" : ""} onClick={() => setTab("scan")}><Camera size={15} /> Scan a demo QR</button>
      <button type="button" role="tab" aria-selected={tab === "create"} className={tab === "create" ? "active" : ""} onClick={() => setTab("create")}><QrCode size={15} /> Create a demo QR</button>
    </div>
    {tab === "scan" ? <div className="demo-qr-content">
      <p>Only Bankify’s local demo QR format is accepted. Scanning fills in payment details for your review; it never submits a payment.</p>
      <video ref={videoRef} className="demo-qr-video" aria-label="Camera QR preview" muted playsInline />
      <div className="demo-qr-actions">{cameraBusy ? <button type="button" className="button button-secondary" onClick={() => { controlsRef.current?.stop(); controlsRef.current = null; setCameraBusy(false); }}><CameraOff size={15} /> Stop camera</button> : <button type="button" className="button button-secondary" onClick={() => void startCamera()}><Camera size={15} /> Use camera</button>}<label className="button button-secondary demo-qr-upload"><Upload size={15} /> Upload QR image<input type="file" accept="image/*" onChange={(event) => void readImage(event.target.files?.[0])} /></label></div>
      <label className="field-label">Paste demo QR data<input value={payloadText} onChange={(event) => setPayloadText(event.target.value)} placeholder="BANKIFY-DEMO-QR:1:…" /></label>
      <button type="button" className="button button-primary" onClick={() => acceptPayload(payloadText)}>Read QR details</button>
    </div> : <form className="demo-qr-content" onSubmit={(event) => void generateQr(event)}>
      <p>Creates an app-only QR for simulated payments. It cannot be paid from an external UPI app.</p>
      <label className="field-label">Recipient name<input required maxLength={60} value={recipient} onChange={(event) => setRecipient(event.target.value)} /></label>
      <label className="field-label">Demo UPI ID<input required maxLength={64} value={upiId} onChange={(event) => setUpiId(event.target.value)} placeholder="merchant@bank" /></label>
      <label className="field-label">Amount in rupees <span className="optional">Optional</span><input inputMode="decimal" type="number" min="0.01" max="10000000" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} /></label>
      <button type="submit" className="button button-primary"><QrCode size={15} /> Generate demo QR</button>
      {qrDataUrl && <div className="demo-qr-result"><Image src={qrDataUrl} width={220} height={220} alt="Bankify simulated payment QR" unoptimized /><div><strong>{recipient}</strong><span>{upiId}</span>{amount && <span>{formatINR(Math.round(Number(amount) * 100))}</span>}<small>SIMULATED · BANKIFY ONLY</small></div></div>}
    </form>}
    {scanError && <p className="demo-qr-error" role="alert">{scanError}</p>}
    <div className="demo-warning"><QrCode size={16} /><span>Demo QR only. No external UPI payment links are opened.</span></div>
  </section>;
}
