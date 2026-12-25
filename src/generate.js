import QRCode from "qrcode";
/** @param {string} url @returns {Promise<string>} */
export async function generate(url, minimum = 1200) {
  const options = {
    errorCorrectionLevel: /** @type {const} */ ("H"),
    margin: 5,
  };
  const modules = QRCode.create(url, options).modules.size + 2 * options.margin;
  return QRCode.toDataURL(url, {
    ...options,
    scale: Math.ceil(minimum / modules),
  });
}
