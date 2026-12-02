"use client";

import Image from "next/image";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowRight, Check, ImagePlus } from "lucide-react";
import { FACILITIES, ROOM_TYPES } from "@/lib/constants";
import { useRouter } from "next/navigation";
import { logRuntimeError } from "@/lib/errors";
import { compressImageUpload } from "@/lib/compress-image";
import { MAX_UPLOAD_TOTAL_BYTES } from "@/lib/upload-limits";

type Notice = { message: string; error: boolean };
type PreparedForm = { data: FormData; warning: string };
type SubmitResponse = { whatsapp?: string; warning?: string; message?: string; redirectTo?: string };

function useSubmit(
  endpoint: string,
  successPath?: string,
  onSuccess?: (data: SubmitResponse) => void,
) {
  const router = useRouter();
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>, prepare?: (form: HTMLFormElement) => Promise<PreparedForm>) {
    event.preventDefault();
    setNotice(null);
    setBusy(true);
    try {
      const form = event.currentTarget;
      const prepared = prepare ? await prepare(form) : { data: new FormData(form), warning: "" };
      const response = await fetch(endpoint, { method: "POST", body: prepared.data, credentials: "same-origin" });
      let data: SubmitResponse & { error?: string };
      try {
        data = await response.json();
      } catch (issue) {
        logRuntimeError(`Could not read form response from ${endpoint}`, issue);
        const message = response.status === 413
          ? "The photos are too large to send. Remove some photos and try again."
          : "The service is temporarily unavailable. Please try again.";
        setNotice({ message, error: true });
        return;
      }
      if (!response.ok) {
        setNotice({
          message: response.status === 413
            ? "The photos are too large to send. Remove some photos and try again."
            : data.error || "Something went wrong. Please try again.",
          error: true,
        });
        return;
      }
      onSuccess?.(data);
      const whatsappUrl = data.whatsapp;
      if (whatsappUrl) {
        const warnings = [prepared.warning, data.warning].filter(Boolean).join(" ");
        setNotice({ message: warnings || "Thank you! Opening WhatsApp to send your details.", error: false });
        setTimeout(() => { window.location.href = whatsappUrl; }, 1200);
      } else {
        setNotice({ message: data.message || "Done.", error: false });
        const destination = data.redirectTo || successPath;
        if (destination) {
          router.replace(destination);
          router.refresh();
        }
      }
    } catch (issue) {
      logRuntimeError(`Form submission failed at ${endpoint}`, issue);
      setNotice({
        message: issue instanceof TypeError
          ? "Network error. Check your connection and try again."
          : issue instanceof Error
            ? issue.message
            : "Something went wrong. Please try again.",
        error: true,
      });
    } finally {
      setBusy(false);
    }
  }
  return { notice, busy, submit, setNotice };
}

async function prepareRoomImages(form: HTMLFormElement): Promise<PreparedForm> {
  const data = new FormData(form);
  data.delete("images");
  data.delete("buildingPhoto");
  const selectedRooms = Array.from(form.querySelector<HTMLInputElement>('input[name="images"]')?.files || []);
  const rooms = selectedRooms.slice(0, 7);
  const building = form.querySelector<HTMLInputElement>('input[name="buildingPhoto"]')?.files?.[0];
  const warnings: string[] = [];
  if (selectedRooms.length > 7) warnings.push("Only 7 room photos can be submitted.");
  for (const [index, file] of rooms.entries()) {
    try {
      data.append("images", await compressImageUpload(file), file.name);
    } catch (error) {
      logRuntimeError(`Could not prepare room photo ${index + 1}`, error);
      warnings.push(error instanceof Error ? error.message : `Room photo ${index + 1} could not be prepared.`);
    }
  }
  if (building) {
    try {
      data.append("buildingPhoto", await compressImageUpload(building), building.name);
    } catch (error) {
      logRuntimeError("Could not prepare building photo", error);
      warnings.push(error instanceof Error ? error.message : "The building photo could not be prepared.");
    }
  }
  const totalImageBytes = [...data.getAll("images"), ...data.getAll("buildingPhoto")]
    .reduce((total, value) => total + (value instanceof File ? value.size : 0), 0);
  if (totalImageBytes > MAX_UPLOAD_TOTAL_BYTES) {
    throw new Error("Photos exceed the 4 MB total upload limit. Remove some photos and try again.");
  }
  return { data, warning: warnings.length ? `${warnings.join(" ")} Your listing will still be submitted without those photos.` : "" };
}

function SubmitMessage({ notice }: { notice: Notice | null }) {
  if (!notice) return null;
  return <p className={notice.error ? "form-error" : "form-success"} role={notice.error ? "alert" : "status"}>{notice.error ? null : <Check size={17} />}{notice.message}</p>;
}

export function OwnerForm() {
  const [previews, setPreviews] = useState<string[]>([]);
  const [buildingPreview, setBuildingPreview] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const { notice, busy, submit } = useSubmit("/api/owner", undefined, (data) => setWhatsapp(data.whatsapp || ""));
  useEffect(() => () => previews.forEach((url) => URL.revokeObjectURL(url)), [previews]);
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    setWhatsapp("");
    void submit(event, prepareRoomImages);
  }

  return <form className="form-stack" onSubmit={onSubmit}>
    <div className="form-grid two">
      <label>Owner name<input name="name" required maxLength={100} /></label>
      <label>Mobile number<input name="mobile" type="tel" inputMode="numeric" pattern="[0-9]{10}" maxLength={10} required /></label>
    </div>
    <div className="form-grid two">
      <label>Area<input name="area" placeholder="Type your area" required maxLength={100} /></label>
      <label>Listing for<select name="audience" defaultValue="Any"><option>Boys PG</option><option>Girls PG</option><option>Family</option><option>Any</option></select></label>
    </div>
    <label>Full address<textarea name="address" rows={3} required maxLength={300} placeholder="Used only by our team; never shown publicly." /></label>
    <div className="form-grid two">
      <label>Monthly rent (₹)<input name="rent" type="number" min="1" step="1" required /></label>
      <label>Security deposit (₹)<input name="deposit" type="number" min="0" step="1" required /></label>
    </div>
    <div className="form-grid two">
      <label>Room type<select name="roomType" defaultValue="Independent"><option>Independent</option><option>Non-Independent</option></select></label>
      <label>Distance from Graphic Era University<input name="distance" maxLength={60} placeholder="e.g. 1.5 km (optional)" /></label>
    </div>
    <fieldset className="checkbox-field"><legend>Facilities (optional)</legend><div className="check-grid">{FACILITIES.map((item) => <label key={item}><input type="checkbox" name="facilities" value={item} /> {item}</label>)}</div></fieldset>
    <label className="upload-field"><span><ImagePlus size={19} /> Room photos <small>(optional, up to 7)</small></span><input type="file" name="images" accept="image/*" multiple onChange={(event) => setPreviews(Array.from(event.target.files || []).slice(0, 7).map((file) => URL.createObjectURL(file)))} /></label>
    {previews.length > 0 && <div className="preview-grid">{previews.map((url) => <Image src={url} alt="Room photo preview" width={84} height={74} unoptimized key={url} />)}</div>}
    <label className="upload-field"><span><ImagePlus size={19} /> PG building photo <small>(optional)</small></span><input type="file" name="buildingPhoto" accept="image/*" onChange={(event) => setBuildingPreview(event.target.files?.[0] ? URL.createObjectURL(event.target.files[0]) : "")} /></label>
    {buildingPreview && <div className="preview-grid"><Image src={buildingPreview} alt="PG building photo preview" width={84} height={74} unoptimized /></div>}
    <label className="consent"><input type="checkbox" name="consent" required /> I agree that Rent Rooms Dehradun can list my room and contact me.</label>
    <input className="honeypot" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" />
    <button className="button button-orange button-full" disabled={busy}>{busy ? "Sending details…" : "Submit your room"} <ArrowRight size={17} /></button>
    <SubmitMessage notice={notice} />
    {whatsapp && <a className="button button-green button-full" href={whatsapp} target="_blank" rel="noreferrer">Open WhatsApp</a>}
    <p className="form-footnote">Your name, mobile and exact address stay private and are never shown on public listings.</p>
  </form>;
}

export function RequirementForm() {
  const [whatsapp, setWhatsapp] = useState("");
  const { notice, busy, submit } = useSubmit("/api/requirements", undefined, (data) => setWhatsapp(data.whatsapp || ""));
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    setWhatsapp("");
    void submit(event);
  }
  return <form className="form-stack" onSubmit={onSubmit}>
    <div className="form-grid two"><label>Name<input name="name" required maxLength={100} /></label><label>Mobile number<input name="mobile" type="tel" inputMode="numeric" pattern="[0-9]{10}" maxLength={10} required /></label></div>
    <div className="form-grid two"><label>Room for<select name="lookingFor" defaultValue="Boys"><option>Boys</option><option>Girls</option><option>Family</option><option>Working Professional</option></select></label><label>Room type<select name="roomType">{ROOM_TYPES.map((type) => <option key={type}>{type}</option>)}</select></label></div>
    <div className="form-grid two"><label>Independent preference<select name="preference"><option>Independent</option><option>Non-Independent</option><option>No preference</option></select></label><label>Preferred area<input name="area" placeholder="Type an area" required maxLength={100} /></label></div>
    <div className="form-grid two"><label>Minimum budget (₹)<input name="budgetMin" type="number" min="0" defaultValue="0" required /></label><label>Maximum budget (₹)<input name="budgetMax" type="number" min="0" required /></label></div>
    <div className="form-grid two"><label>Move-in date<input name="moveIn" type="date" /></label><label>Number of people<input name="people" type="number" min="1" max="30" defaultValue="1" required /></label></div>
    <fieldset className="checkbox-field"><legend>Facilities wanted</legend><div className="check-grid">{FACILITIES.map((item) => <label key={item}><input type="checkbox" name="facilities" value={item} /> {item}</label>)}</div></fieldset>
    <label>Other requirement<textarea name="other" rows={3} maxLength={1000} placeholder="Anything else we should know?" /></label>
    <input className="honeypot" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" />
    <button className="button button-orange button-full" disabled={busy}>{busy ? "Sending request…" : "Send my room request"} <ArrowRight size={17} /></button>
    <SubmitMessage notice={notice} />
    {whatsapp && <a className="button button-green button-full" href={whatsapp} target="_blank" rel="noreferrer">Open WhatsApp</a>}
  </form>;
}
