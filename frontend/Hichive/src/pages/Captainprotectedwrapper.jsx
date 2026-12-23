import { useContext, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CaptainDataContext } from "../context/Captaincontext";
import { captainApi, errorMessage, tokenKey } from "../lib/api";

const Captainprotectedwrapper = ({ children }) => {
  const navigate = useNavigate();
  const { setCaptain } = useContext(CaptainDataContext);
  const [state, setState] = useState({ loading: true, error: "" });

  useEffect(() => {
    if (!localStorage.getItem(tokenKey.captain)) {
      navigate("/captain-login");
      return;
    }
    captainApi
      .get("/captain/profile")
      .then(({ data }) => {
        setCaptain(data.captain);
        setState({ loading: false, error: "" });
      })
      .catch((error) => {
        // Only log out when the session is really over, not when the network drops
        if (error.response?.status === 401) {
          localStorage.removeItem(tokenKey.captain);
          navigate("/captain-login");
        } else {
          setState({ loading: false, error: errorMessage(error) });
        }
      });
  }, [navigate, setCaptain]);

  if (state.loading) return <div className="p-6">Loading...</div>;
  if (state.error) return <div className="p-6 text-red-700">{state.error}</div>;
  return <>{children}</>;
};

export default Captainprotectedwrapper;
