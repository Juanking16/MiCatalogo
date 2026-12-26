(() => {
  const PLAYLATINSRC = "https://playlatinsrc.co";
  const REPELISHD = "https://repelis-hd.online";
  const CUEVANA3 = "https://www3.cuevana3.is";
  const FACILITOPLAY = "https://facilitoplay.com";

  function buildUrl(provider, item, type, season = 1, episode = 1, language = "latino") {
    const id = encodeURIComponent(item.id);
    const imdb = item.imdb_id ? encodeURIComponent(item.imdb_id) : "";
    const title = String(item.title || "").trim();
    const searchTitle = title.normalize("NFD").replace(/[\u0300-\u036f]/g, "");

    if (provider === "playlatinsrc") {
      if (!imdb) throw new Error("Este título no tiene identificador IMDb.");
      const path = type === "tv" ? "serial/" : "movie/";
      return PLAYLATINSRC + "/" + path + imdb + "?lang=" + encodeURIComponent(language);
    }

    if (provider === "repelishd") {
      return REPELISHD + "/buscar?q=" + encodeURIComponent(searchTitle);
    }

    if (provider === "cuevana3") {
      return CUEVANA3 + "/search/" + encodeURIComponent(searchTitle);
    }

    if (provider === "facilitoplay") {
      return type === "tv"
        ? FACILITOPLAY + "/e/serie/" + id + "/" + encodeURIComponent(season) + "/" + encodeURIComponent(episode)
        : FACILITOPLAY + "/e/pelicula/" + id;
    }

    throw new Error("Proveedor no reconocido.");
  }

  window.MiCatalogoProviders = {
    list: [
      { value: "playlatinsrc", label: "PlayLatinSRC" },
      { value: "repelishd", label: "RePelisHD · búsqueda" },
      { value: "cuevana3", label: "Cuevana3 · búsqueda" },
      { value: "facilitoplay", label: "FacilitoPlay" }
    ],
    buildUrl
  };
})();
