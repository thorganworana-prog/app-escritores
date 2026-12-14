import { useEffect, useState } from "react";
import { useProyecto } from "../store";

export function Imagen({ ruta, className }: { ruta?: string; className?: string }) {
  const { repo } = useProyecto();
  const [url, setUrl] = useState("");
  useEffect(() => {
    let vivo = true;
    if (ruta) repo.urlImagen(ruta).then((u) => vivo && setUrl(u));
    else setUrl("");
    return () => {
      vivo = false;
    };
  }, [repo, ruta]);
  return url ? <img src={url} className={className} alt="" /> : <div className={`${className ?? ""} sin-imagen`} />;
}
