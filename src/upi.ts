import { generate } from "./generate.js";

export function paymentQr(upi: string, payee: string, amount: number) {
  return generate(
    "upi://pay?" +
      new URLSearchParams({
        pa: upi,
        pn: payee,
        am: amount.toFixed(2),
        cu: "INR",
      })
        .toString()
        .replaceAll("+", "%20")
        // UPI apps expect a plain @ in the ID.
        .replace("%40", "@"),
    600,
  );
}

export async function paymentImage(file: FormDataEntryValue | null) {
  if (!(file instanceof File) || !file.size)
    return { image_type: null, image_data: null };
  if (file.size > 1048576 || !["image/jpeg", "image/png"].includes(file.type))
    throw Error("Choose a JPEG or PNG up to 1 MB.");
  const image_data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = () => reject(Error("Could not read the file."));
    reader.readAsDataURL(file);
  });
  return { image_type: file.type, image_data };
}
