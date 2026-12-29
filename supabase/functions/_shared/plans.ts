export const plans = [
  {
    id: "digital",
    name: "Starter",
    month: 49,
    ordering: false,
    features: [
      "Shareable menu link and printable QR code",
      "Dish photos and unlimited menu updates",
      "Custom branding, search and diet filters",
      "Editable Google review requests",
      "Hosted menu and category management",
      "Permanent QR link while active",
    ],
  },
  {
    id: "whatsapp",
    name: "Plus",
    month: 149,
    ordering: true,
    features: [
      "Everything in Starter",
      "Pre-filled WhatsApp messages for delivery",
      "Cart with quantities and estimated totals",
      "Takeaway UPI verification and receipts",
      "Custom enquiries for cakes, catering and more",
    ],
  },
] as const;
export const rupees = (value: number) => "₹" + value.toLocaleString("en-IN");
