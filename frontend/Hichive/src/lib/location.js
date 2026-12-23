const messages = {
  1: "Location is blocked. Allow it for this site in your browser settings.",
  2: "Your location isn't available right now.",
  3: "Finding your location took too long. Try again.",
};

export const locationError = (error) => new Error(messages[error.code] || messages[2]);

export const getPosition = () =>
  new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(locationError({ code: 2 }));
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: coords.latitude, lng: coords.longitude }),
      (error) => reject(locationError(error)),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 }
    );
  });
