let cached = null;

export async function getConfig() {
  if (!cached) {
    const response = await fetch("/api/v1/ui/config");
    if (!response.ok) {
      throw new Error("Configuration de l'interface indisponible.");
    }
    cached = await response.json();
  }
  return cached;
}
