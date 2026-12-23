import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { captainApi, tokenKey } from "../lib/api";

const Captainlogout = () => {
  const navigate = useNavigate();

  useEffect(() => {
    // Leave this device logged out even if the server can't be reached
    captainApi
      .get("/captain/logout")
      .catch((error) => console.error("Logout error:", error.message))
      .finally(() => {
        localStorage.removeItem(tokenKey.captain);
        navigate("/captain-login");
      });
  }, [navigate]);

  return <div className="p-6">Logging out...</div>;
};

export default Captainlogout;
