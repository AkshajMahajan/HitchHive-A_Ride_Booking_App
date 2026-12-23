export const rupees = (amount) => `₹${Number(amount).toLocaleString("en-IN")}`;

export const distance = (metres) =>
  metres < 1000 ? `${Math.round(metres / 10) * 10} m` : `${(metres / 1000).toFixed(1)} km`;

export const duration = (seconds) => {
  const minutes = Math.max(1, Math.round(seconds / 60));
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
};

export const dateTime = (value) =>
  new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });

export const fullName = (person) =>
  [person?.fullname?.firstname, person?.fullname?.lastname].filter(Boolean).join(" ");
