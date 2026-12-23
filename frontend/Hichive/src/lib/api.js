import axios from "axios";

export const BASE_URL = import.meta.env.VITE_BASE_URL || "http://localhost:5000";

// Riders and captains keep separate tokens, so both can be logged in on one browser
export const tokenKey = { user: "token", captain: "captain-token" };

const client = (role) => {
  const instance = axios.create({ baseURL: BASE_URL });
  instance.interceptors.request.use((config) => {
    const token = localStorage.getItem(tokenKey[role]);
    if (token) config.headers.Authorization = `Bearer ${token}`;
    return config;
  });
  return instance;
};

export const userApi = client("user");
export const captainApi = client("captain");

export const errorMessage = (error) => {
  const data = error.response?.data;
  if (data) return data.message || data.errors?.[0]?.msg || data.error || "Something went wrong. Try again.";
  return "Can't reach HitchHive. Check your connection and try again.";
};
