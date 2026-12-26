export const fetchChatResponse = async (prompt: string, language: string, role?: string) => {
  const res = await fetch("/api/chat", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prompt, language, role })
  });
  if (!res.ok) throw new Error("Failed to fetch response");
  const data = await res.json();
  return data.response;
};

export const fetchVisionDiagnosis = async (imageBase64: string, language: string, role?: string) => {
  const res = await fetch("/api/vision", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ imageBase64, language, role })
  });
  if (!res.ok) throw new Error("Failed to parse image");
  return res.json();
};

export const fetchWeather = async (queryOpts?: {
  lat?: number;
  lon?: number;
  city?: string;
  state?: string;
}) => {
  const params = new URLSearchParams();
  if (queryOpts?.lat !== undefined && queryOpts?.lon !== undefined) {
    params.set("lat", String(queryOpts.lat));
    params.set("lon", String(queryOpts.lon));
  } else if (queryOpts?.city) {
    params.set("city", queryOpts.city);
    if (queryOpts.state) params.set("state", queryOpts.state);
  }
  const query = params.toString();
  const res = await fetch(query ? `/api/weather?${query}` : "/api/weather");
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to fetch weather");
  }
  return res.json();
};

export const fetchSprayRecommendation = async (forecastData: unknown) => {
  const res = await fetch("/api/weather/spray-recommendation", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ forecastData })
  });
  if (!res.ok) throw new Error("Failed to fetch spray recommendation");
  return res.json();
};

export const fetchMarketPrices = async (
  state?: string,
  refresh = false,
  commodity?: string
) => {
  const params = new URLSearchParams();
  if (state) params.set("state", state);
  if (refresh) params.set("refresh", "true");
  if (commodity) params.set("commodity", commodity);
  const query = params.toString();
  const res = await fetch(query ? `/api/market?${query}` : "/api/market");
  if (!res.ok) throw new Error("Failed to fetch market prices");
  return res.json();
};

export interface CheckoutRequestItem {
  productId: string;
  quantity: number;
}

export const checkoutAgriShop = async (
  _sessionUid: string,
  payload: {
    items: CheckoutRequestItem[];
    deliveryAddress: string;
    buyerPhone: string;
    buyerName?: string;
    isGroupBuy?: boolean;
    societyCode?: string | null;
  }
) => {
  const res = await fetch("/api/shop/checkout", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || "Failed to place order. Please try again.");
  }
  return data;
};
