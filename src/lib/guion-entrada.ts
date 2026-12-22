const CLAVE = "ptv-entrada-vista";

/**
 * Corre antes de que se pinte la página, para que no se vea el contenido y
 * recién después el telón. Marca <html data-entrada> una vez por sesión.
 */
export const GUION_ENTRADA = `try{if(sessionStorage.getItem("${CLAVE}")!=="1"&&!matchMedia("(prefers-reduced-motion: reduce)").matches)document.documentElement.dataset.entrada="1";sessionStorage.setItem("${CLAVE}","1")}catch(e){}`;
