import { Platform } from "react-native";

const LAN_API_BASE_URL = "http://192.168.0.106:8000/api/v1";
const LOCAL_API_BASE_URL = "http://127.0.0.1:8000/api/v1";

export const API_BASE_URL = Platform.OS === "web" ? LOCAL_API_BASE_URL : LAN_API_BASE_URL;
