// Para un teléfono físico, asigná EXPO_PUBLIC_API_URL a la IP local de la PC.
// El valor por defecto conserva la dirección local que ya usaba este proyecto.
const API_URL = (process.env.EXPO_PUBLIC_API_URL || "http://192.168.1.36:3001").replace(/\/$/, "");
export default API_URL;
