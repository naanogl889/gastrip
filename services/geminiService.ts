import { GoogleGenAI, Type } from "@google/genai";
import { AiInsight, TripData, HelperType } from "../types";
import { CARS } from "./cars";

const apiKey = import.meta.env.VITE_GEMINIAPIKEY as string | undefined;
const ai = apiKey ? new GoogleGenAI({ apiKey }) : null;
const parseNumber = (value: unknown): number | null => {
  const match = String(value ?? "").match(/[0-9]+(?:[.,][0-9]+)?/);
  if (!match) return null;
  const number = Number(match[0].replace(",", "."));
  return Number.isFinite(number) ? number : null;
};
const getJson = async (url: string) => {
  const response = await fetch(url);
  if (!response.ok) throw new Error("El servicio no está disponible ahora.");
  return response.json();
};

async function geocode(place: string) {
  const url = "https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=" + encodeURIComponent(place);
  const results = await getJson(url);
  if (!results?.length) throw new Error("No encontramos «" + place + "». Añade ciudad y país.");
  return { lat: Number(results[0].lat), lon: Number(results[0].lon) };
}
async function getDistance(origin: string, destination: string) {
  const [from, to] = await Promise.all([geocode(origin), geocode(destination)]);
  const url = "https://router.project-osrm.org/route/v1/driving/" + from.lon + "," + from.lat + ";" + to.lon + "," + to.lat + "?overview=false";
  const route = await getJson(url);
  const meters = route?.routes?.[0]?.distance;
  if (!Number.isFinite(meters)) throw new Error("No se encontró una ruta por carretera.");
  const secs = route?.routes?.[0]?.duration; try{localStorage.setItem('gastrip_route_meta',JSON.stringify({origin,destination,km:Math.round(meters/100)/10,minutes:Number.isFinite(secs)?Math.round(secs/60):null}))}catch{} return Math.round(meters / 100) / 10;
}

async function getPrice(city: string, fuelType: string) {
  const base = "https://api.preciosgasolina.es/v1";
  const fuel = /di[eé]sel|gas[oó]leo/i.test(fuelType) ? "diesel" : "gasoline_95";
  const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
  let level = "spain";
  let code = "";
  const query = city.trim();
  if (query) {
    const search = await getJson(base + "/search?q=" + encodeURIComponent(query));
    const places = search?.data?.results ?? [];
    const normalizedQuery = normalize(query);
    const match = places.find((place: any) => normalize(String(place.name ?? "")) === normalizedQuery && ["municipality", "province"].includes(place.level))
      ?? places.find((place: any) => ["municipality", "province"].includes(place.level));
    if (!match) throw new Error("No encontramos esa localidad. Prueba con el nombre de una ciudad o provincia española.");
    level = match.level;
    code = String(match.code);
  }
  const params = new URLSearchParams({ level, fuel });
  if (code) params.set("code", code);
  const data = await getJson(base + "/prices?" + params.toString());
  const average = data?.data?.fuels?.find((item: any) => item.fuel === fuel)?.average;
  if (!Number.isFinite(average) || average <= 0) throw new Error("No hay precios disponibles para esa zona y combustible.");
  return Math.round(average * 1000) / 1000;
}

function estimateConsumption(model: string, route: string) {
  const q = model.toLowerCase().trim();
  const car = CARS.find(c => c.name.toLowerCase() === q) ?? CARS.find(c => q.length > 3 && c.name.toLowerCase().includes(q));
  if (car) return route === "urbano" ? car.ciudad : route === "carretera" ? car.carretera : car.mixto;
  const value = model.toLowerCase();
  let consumption = /h[ií]brid|phev/.test(value) ? 4.8 : /di[eé]sel|tdi|hdi|dci/.test(value) ? 6.2 : /suv|4x4|cayenne/.test(value) ? 8.2 : /deportivo|sport|amg| rs /.test(value) ? 10.5 : 6.8;
  if (route === "urbano") consumption *= 1.18;
  if (route === "carretera") consumption *= 0.88;
  return Math.round(consumption * 10) / 10;
}

export const getFuelInsights = async (data: TripData): Promise<AiInsight[]> => {
  if (ai) {
    try {
      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: "Analiza un viaje de " + data.distance + " km, consumo " + data.consumption + " L/100 km y combustible a " + data.price + " €/L.",
        config: { systemInstruction: "Da tres consejos breves de ahorro en español.", responseMimeType: "application/json", responseSchema: { type: Type.ARRAY, items: { type: Type.OBJECT, properties: { title: { type: Type.STRING }, tip: { type: Type.STRING }, impact: { type: Type.STRING } }, required: ["title", "tip", "impact"] } } },
      });
      if (response.text) return JSON.parse(response.text) as AiInsight[];
    } catch { /* respaldo local */ }
  }
  return [
    { title: "Conduce con suavidad", tip: "Anticipa las frenadas y mantén una velocidad constante para reducir el consumo.", impact: "medium" },
    { title: "Revisa los neumáticos", tip: "Comprueba la presión en frío según las indicaciones del fabricante.", impact: "low" },
    { title: "Coste cada 100 km", tip: "Con tus datos, cada 100 km cuestan aproximadamente " + (data.consumption * data.price).toFixed(2) + " €.", impact: "low" },
  ];
};

export const getSmartHelper = async (type: HelperType, params: any): Promise<number | null> => {
  if (type === "distance") {
    if (!params.origin?.trim() || !params.destination?.trim()) throw new Error("Indica origen y destino.");
    return getDistance(params.origin.trim(), params.destination.trim());
  }
  if (type === "price") return getPrice(params.city || "", params.fuelType || "gasolina");
  if (type === "consumption") {
    if (!params.carModel?.trim()) throw new Error("Escribe marca y modelo del vehículo.");
    if (ai) {
      try {
        const response = await ai.models.generateContent({ model: "gemini-2.5-flash", contents: "Estima el consumo en L/100 km del vehículo " + params.carModel + " en recorrido " + params.routeType + ". Devuelve solo el número.", config: { systemInstruction: "Devuelve solo un número decimal. Estimación realista de consumo medio." } });
        const value = parseNumber(response.text);
        if (value !== null && value > 0 && value < 40) return value;
      } catch { /* estimación local sin clave o sin conexión */ }
    }
    return estimateConsumption(params.carModel, params.routeType);
  }
  return null;
};
