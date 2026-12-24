export const fetchChatResponse = async (prompt: string, language: string, role?: string) => {
  const res = await fetch("/api/chat", {
    method: "POST",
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
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ imageBase64, language, role })
  });
  if (!res.ok) throw new Error("Failed to parse image");
  return res.json();
};

export const fetchWeather = async (lat?: number, lon?: number) => {
  const params = new URLSearchParams();
  if (lat !== undefined && lon !== undefined) {
    params.set("lat", String(lat));
    params.set("lon", String(lon));
  }
  const query = params.toString();
  const res = await fetch(query ? `/api/weather?${query}` : "/api/weather");
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to fetch weather");
  }
  return res.json();
};

export const fetchSprayRecommendation = async (forecastData: any) => {
  const res = await fetch("/api/weather/spray-recommendation", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ forecastData })
  });
  if (!res.ok) throw new Error("Failed to fetch spray recommendation");
  return res.json();
};

export const fetchMarketPrices = async (state?: string, refresh = false) => {
  const params = new URLSearchParams();
  if (state) params.set("state", state);
  if (refresh) params.set("refresh", "true");
  const query = params.toString();
  const res = await fetch(query ? `/api/market?${query}` : "/api/market");
  if (!res.ok) throw new Error("Failed to fetch market prices");
  return res.json();
};
