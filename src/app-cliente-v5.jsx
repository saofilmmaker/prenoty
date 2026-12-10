// v5 — build 2026-05-11
import { useState, useEffect, useRef } from "react";
import { Helmet } from "react-helmet-async";
import { useParams } from "react-router-dom";
import { Scissors, Calendar, X, Clock, User, Check, CreditCard, ArrowLeft, ArrowRight, Sparkles, MapPin, Phone, Star, Mail, Camera, Globe, ChevronDown, Image as ImageIcon, Heart, Flower2, Share2, Smartphone, CalendarPlus, Snowflake, Leaf } from "lucide-react";
import WhatsAppAssistenza from "./whatsapp-assistenza";
import { supabase } from "./supabase";

// Effetto liquid glass dei riquadri ferie / aperture speciali (stessa ricetta dei pulsanti della home)
const GLASS_SHADOW = "inset 0 0 0 1px rgba(255,255,255,.35), inset 1.8px 3px 0 -2px rgba(255,255,255,.95), inset -2px -2px 0 -2px rgba(255,255,255,.8), inset -3px -8px 1px -6px rgba(255,255,255,.6), inset -.3px -1px 4px 0 rgba(0,0,0,.08), inset -1.5px 2.5px 0 -2px rgba(0,0,0,.14), inset 0 3px 4px -2px rgba(0,0,0,.14), 0 1px 5px 0 rgba(0,0,0,.08), 0 6px 16px 0 rgba(0,0,0,.06)";
// Pulsante "Prenota ora": pillola viola #6c5ce7 con effetto liquid glass
const BTN_PRENOTA_STYLE = {
  backgroundColor: "#6c5ce7", color: "#fff", letterSpacing: "0.2em", borderRadius: 999,
  textShadow: "0 1px 2px rgba(0,0,0,.28)",
  backdropFilter: "blur(8px) saturate(150%)", WebkitBackdropFilter: "blur(8px) saturate(150%)",
  boxShadow: "inset 0 0 0 1px rgba(255,255,255,.18), inset 1.8px 3px 0 -2px rgba(255,255,255,.9), inset -2px -2px 0 -2px rgba(255,255,255,.8), inset -3px -8px 1px -6px rgba(255,255,255,.6), inset -.3px -1px 4px 0 rgba(0,0,0,.14), inset -1.5px 2.5px 0 -2px rgba(0,0,0,.22), inset 0 3px 4px -2px rgba(0,0,0,.22), 0 1px 5px 0 rgba(0,0,0,.12), 0 8px 18px 0 rgba(108,92,231,.25)",
};
const COLONNE_PUBBLICHE_SALONE = [
  "id", "nome", "slug", "tipo", "indirizzo", "telefono", "email", "descrizione", "logo", "copertina", "copertina_y",
  "galleria", "social", "orari", "staff", "recensioni", "metodi_pagamento",
  "mostra_galleria", "mostra_mappa", "mostra_orari", "mostra_recensioni", "mostra_social",
  "blocco_occupato", "blocco_sovrapposizione", "limite_sovrapposizione", "prenotazione_anticipo", "blocco_orario_chiusura",
  "ferie_attive", "ferie_dal", "ferie_al", "ferie_messaggio", "chiusure_temporanee", "aperture_straordinarie",
  "stato_abbonamento", "abbonamento_attivo", "piano_speciale", "prova_scade_il",
].join(",");
const CERCHIO_SHADOW = "inset 0 2px 2px rgba(255,255,255,.6), inset 0 -2px 3px rgba(0,0,0,.12)";

// Icona ombrellone (Tabler "beach") — lucide ha solo l'ombrello da pioggia
const IconaOmbrellone = ({ className }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M17.553 16.75a7.5 7.5 0 0 0 -10.606 0" />
    <path d="M18 3.804a6 6 0 0 0 -8.196 2.196l10.392 6a6 6 0 0 0 -2.196 -8.196z" />
    <path d="M16.732 10c1.658 -2.87 2.225 -5.644 1.268 -6.196c-.957 -.552 -3.075 1.326 -4.732 4.196" />
    <path d="M15 9l-3 5.196" />
    <path d="M3 19.25a2.4 2.4 0 0 1 1 -.25a2.4 2.4 0 0 1 2 1a2.4 2.4 0 0 0 2 1a2.4 2.4 0 0 0 2 -1a2.4 2.4 0 0 1 2 -1a2.4 2.4 0 0 1 2 1a2.4 2.4 0 0 0 2 1a2.4 2.4 0 0 0 2 -1a2.4 2.4 0 0 1 2 -1a2.4 2.4 0 0 1 1 .25" />
  </svg>
);

// Regola "i servizi devono finire entro la chiusura".
// orarioGiorno es. "09:00-12:00 15:00-19:00"; slots es. ["09:00","09:05",...].
// Ritorna gli orari troppo tardi per la durata scelta e, per ogni chiusura, l'ultimo orario valido.
export function limitiChiusura(orarioGiorno, slots, durata) {
  const inMinuti = (t) => { const [h, m] = String(t).split(":").map(Number); return h * 60 + m; };
  const fasce = String(orarioGiorno || "").trim().split(" ")
    .map(f => { const [da, a] = f.split("-"); return { da: da ? inMinuti(da) : NaN, a: a ? inMinuti(a) : NaN, fine: a }; })
    .filter(f => !isNaN(f.da) && !isNaN(f.a) && f.a > f.da)
    .sort((x, y) => x.da - y.da);
  // Fasce attaccate o sovrapposte (es. 09:00-13:00 13:00-18:00) valgono come una sola
  const unite = [];
  for (const f of fasce) {
    const prec = unite[unite.length - 1];
    if (prec && f.da <= prec.a) { if (f.a > prec.a) { prec.a = f.a; prec.fine = f.fine; } }
    else unite.push({ ...f });
  }
  const oltre = new Set();
  const chiusure = unite.map(f => {
    let ultimo = null;
    for (const slot of slots) {
      const t = inMinuti(slot);
      if (t < f.da || t >= f.a) continue;
      if (t + durata > f.a) oltre.add(slot);
      else if (ultimo === null || t > inMinuti(ultimo)) ultimo = slot;
    }
    return { chiusura: f.fine, ultimo, tagliata: slots.some(sl => oltre.has(sl) && inMinuti(sl) >= f.da && inMinuti(sl) < f.a) };
  });
  return { oltre, chiusure };
}

// Normalizza numero di telefono: rimuove +39, 0039, spazi, trattini
function normalizzaTel(tel) {
  if (!tel) return "";
  let n = tel.replace(/[\s\-().]/g, "");
  if (n.startsWith("+39")) n = n.slice(3);
  else if (n.startsWith("0039")) n = n.slice(4);
  else if (n.startsWith("39") && n.length > 10) n = n.slice(2);
  return n;
}

// =============================================================
// CONFIGURAZIONE PER TIPO DI ATTIVITÀ
// In produzione viene letta dal salone in Supabase
// =============================================================
const CONFIG_ATTIVITA = {
  parrucchiere: {
    nome: "Parrucchiere",
    icona: Scissors,
    operatoreSing: "Operatore",
    operatorePlur: "I nostri operatori",
    tagline: "Il tuo stile, prenotato",
    pagaInLoco: "Paga in salone",
    pagaInLocoSub: "Al termine del servizio",
  },
  estetista: {
    nome: "Estetista",
    icona: Sparkles,
    operatoreSing: "Estetista",
    operatorePlur: "Le nostre estetiste",
    tagline: "La tua bellezza, su misura",
    pagaInLoco: "Paga in centro",
    pagaInLocoSub: "Al termine del trattamento",
  },
  spa: {
    nome: "SPA",
    icona: Flower2,
    operatoreSing: "Terapista",
    operatorePlur: "I nostri terapisti",
    tagline: "Il tuo momento di puro relax",
    pagaInLoco: "Paga in struttura",
    pagaInLocoSub: "Al termine del trattamento",
  },
  generico: {
    nome: "Altro",
    icona: Calendar,
    operatoreSing: "Operatore",
    operatorePlur: "Il nostro team",
    tagline: "Il tuo appuntamento, semplice",
    pagaInLoco: "Paga in loco",
    pagaInLocoSub: "Al termine dell'appuntamento",
  },
};

export default function AppCliente() {
  // TEMA (il cliente può scegliere; il salone ha un default)
  const [tema, setTema] = useState(() => localStorage.getItem("prenoty-tema") || "chiaro");
  useEffect(() => { localStorage.setItem("prenoty-tema", tema); }, [tema]);

  // Modal "Aggiungi alla home" — banner istruzioni PWA su mobile
  const [pwaModalAperto, setPwaModalAperto] = useState(false);

  // LIGHTBOX galleria — naviga tra le foto
  const [lightboxIndex, setLightboxIndex] = useState(null);
  const [tutteLeGalleria, setTutteLeGalleria] = useState(false);
  const touchStartX = useRef(0);

  // Visualizzatore foto team (singola foto + nome/ruolo)
  const [teamFoto, setTeamFoto] = useState(null);

  const fotoUrlDa = (foto) => (typeof foto === "string" ? foto : foto?.url);
  const chiudiLightbox = () => setLightboxIndex(null);
  const lightboxPrev = () => setLightboxIndex(i => {
    const n = salone.galleria.length;
    return i === null ? null : (i - 1 + n) % n;
  });
  const lightboxNext = () => setLightboxIndex(i => {
    const n = salone.galleria.length;
    return i === null ? null : (i + 1) % n;
  });

  // Frecce tastiera per il lightbox (desktop)
  useEffect(() => {
    if (lightboxIndex === null) return;
    const onKey = (e) => {
      if (e.key === "Escape") chiudiLightbox();
      else if (e.key === "ArrowLeft") lightboxPrev();
      else if (e.key === "ArrowRight") lightboxNext();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightboxIndex]); // eslint-disable-line

  // Modal e toast condivisione (con fallback)
  const [shareModalAperto, setShareModalAperto] = useState(false);
  const [linkCopiato, setLinkCopiato] = useState(false);

  // Funzione condividi — strategia a 3 livelli
  const condividiSalone = async () => {
    const url = `https://prenoty.com/${slug}`;
    const datiCondivisione = {
      title: salone.nome,
      text: `Prenota un appuntamento da ${salone.nome}`,
      url: url,
    };

    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share(datiCondivisione);
        return;
      } catch (err) {
        if (err.name === "AbortError") return;
      }
    }

    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(url);
        setLinkCopiato(true);
        setTimeout(() => setLinkCopiato(false), 2000);
        return;
      } catch (err) {}
    }

    setShareModalAperto(true);
  };

  // Rileva iOS per istruzioni PWA specifiche
  const isIOS = typeof window !== "undefined" && /iPad|iPhone|iPod/.test(navigator.userAgent);
  const T = tema === "chiaro" ? {
    bg: "#f4f3ff", card: "#ffffff", border: "#e0dcff", borderStrong: "#c4bdf8",
    text: "#1e1b3a", textSoft: "#4a4580", textMuted: "#9b96c8",
    accent: "#6c5ce7", accentSoft: "#ede9ff",
    dark: "#1e1b3a",
  } : {
    bg: "#12102a", card: "#1c1a35", border: "#2e2a52", borderStrong: "#3f3a6e",
    text: "#f0eeff", textSoft: "#a29bfe", textMuted: "#6c6a9e",
    accent: "#a29bfe", accentSoft: "#2a2550",
    dark: "#f0eeff",
  };

  // Caselle in vetro chiaro (stesso linguaggio dei riquadri ferie / aperture speciali)
  const vetroCard = {
    backgroundColor: tema === "chiaro" ? "rgba(255,255,255,.62)" : "rgba(255,255,255,.06)",
    border: "none", borderRadius: 16,
    backdropFilter: "blur(8px) saturate(150%)", WebkitBackdropFilter: "blur(8px) saturate(150%)",
    boxShadow: tema === "chiaro"
      ? "inset 0 0 0 1px rgba(255,255,255,.75), inset 1.5px 2.5px 0 -2px #fff, inset -1.5px -1.5px 0 -2px rgba(255,255,255,.9), inset 0 -3px 5px -3px rgba(108,92,231,.14), 0 1px 4px rgba(108,92,231,.10), 0 6px 16px rgba(108,92,231,.08)"
      : "inset 0 0 0 1px rgba(255,255,255,.10), inset 1.5px 2.5px 0 -2px rgba(255,255,255,.30), inset -1.5px -1.5px 0 -2px rgba(255,255,255,.15), 0 1px 4px rgba(0,0,0,.25), 0 6px 16px rgba(0,0,0,.20)",
  };
  const vetroPill = { ...vetroCard, borderRadius: 999, cursor: "pointer", fontFamily: "inherit" };

  const [step, setStep] = useState(0);
  const [serviziScelti, setServiziScelti] = useState([]);
  const [staffScelto, setStaffScelto] = useState(null);
  const [data, setData] = useState(null);
  const [ora, setOra] = useState(null);
  const [nome, setNome] = useState("");
  const [telefono, setTelefono] = useState("");
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");
  const [paga, setPaga] = useState(null);
  const [codiceBonifico, setCodiceBonifico] = useState(null);
  const [causaleCopiata, setCausaleCopiata] = useState(false);
  const [ibanCopiato, setIbanCopiato] = useState(false);

  // Stripe
  const stripeRef = useRef(null);       // istanza Stripe
  const elementsRef = useRef(null);     // istanza Elements
  const [stripeIntent, setStripeIntent] = useState(null);   // { client_secret, stripe_pk }
  const [stripeReady, setStripeReady] = useState(false);    // Payment Element montato
  const [stripeLoading, setStripeLoading] = useState(false);
  const [stripeError, setStripeError] = useState(null);

  // DATI SALONE da Supabase
  const [salone, setSalone] = useState({
    nome: "", tipoAttivita: "generico", indirizzo: "", telefono: "", email: "",
    logo: null, copertina: null, copertina_y: 50, descrizione: "", galleria: [], social: { instagram: "", facebook: "", tiktok: "", sito: "" },
    orari: { lun: "09:00-19:00", mar: "09:00-19:00", mer: "09:00-19:00", gio: "09:00-19:00", ven: "09:00-19:00", sab: "09:00-18:00", dom: "Chiuso" },
    mostraRecensioni: true, mostraMappa: true, mostraOrari: true, mostraGalleria: true, mostraSocial: true,
    metodiPagamento: { stripe: false, bonifico: false, inSalone: true },
  });
  const [servizi, setServizi] = useState([]);
  const [caricamento, setCaricamento] = useState(true);
  const [nonTrovato, setNonTrovato] = useState(false);

  // Carica dati reali da Supabase usando lo slug dall'URL
  const { slug } = useParams();
  useEffect(() => {
    const carica = async () => {
      // Solo le colonne che la pagina pubblica usa davvero (le altre non sono leggibili da chi non ha l'accesso)
      const { data: saloneDb } = await supabase
        .from("saloni").select(COLONNE_PUBBLICHE_SALONE).eq("slug", slug).single();
      if (!saloneDb) { setNonTrovato(true); setCaricamento(false); return; }
      setSalone(prev => ({ 
        ...prev, 
        ...saloneDb, 
        id: saloneDb.id,
        tipoAttivita: saloneDb.tipo || "generico",
        galleria: saloneDb.galleria || [],
        orari: saloneDb.orari || prev.orari,
        social: saloneDb.social || prev.social,
        logo: saloneDb.logo || null,
        copertina: saloneDb.copertina || null,
        copertina_y: saloneDb.copertina_y ?? 50,
        descrizione: saloneDb.descrizione || prev.descrizione,
        mostraRecensioni: saloneDb.mostra_recensioni ?? true,
        mostraMappa: saloneDb.mostra_mappa ?? true,
        mostraOrari: saloneDb.mostra_orari ?? true,
        mostraGalleria: saloneDb.mostra_galleria ?? true,
        mostraSocial: saloneDb.mostra_social ?? true,
        bloccoSovrapposizione: saloneDb.blocco_sovrapposizione ?? false,
        limiteSovrapposizione: saloneDb.limite_sovrapposizione ?? 3,
        bloccoOccupato: saloneDb.blocco_occupato ?? false,
        bloccoOrarioChiusura: saloneDb.blocco_orario_chiusura ?? false,
        prenotazioneAnticipo: saloneDb.prenotazione_anticipo || "1mese",
        ferieAttive: saloneDb.ferie_attive ?? false,
        ferieDal: saloneDb.ferie_dal || null,
        ferieAl: saloneDb.ferie_al || null,
        ferieMessaggio: saloneDb.ferie_messaggio || "",
        chiusureTemporanee: saloneDb.chiusure_temporanee || [],
        apertureStraordinarie: saloneDb.aperture_straordinarie || [],
        metodiPagamento: (() => {
          const mp = { ...(saloneDb.metodi_pagamento || prev.metodiPagamento) };
          delete mp.stripe_sk; // la chiave segreta non va mai al frontend
          return mp;
        })(),
      }));
      const { data: serviziDb } = await supabase
        .from("servizi").select("*").eq("salone_id", saloneDb.id).order("posizione", { ascending: true });
      if (serviziDb) setServizi(serviziDb);
      if (Array.isArray(saloneDb.recensioni)) setRecensioni(saloneDb.recensioni.filter(r => !r.nascosta));
      setCaricamento(false);
    };
    carica();
  }, [slug]);

  // GEOCODING indirizzo → coordinate per la mappa
  const [mapCoords, setMapCoords] = useState(null);
  useEffect(() => {
    if (!salone.indirizzo) return;
    fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(salone.indirizzo)}&format=json&limit=1`)
      .then(r => r.json())
      .then(data => {
        if (data && data[0]) {
          const lat = parseFloat(data[0].lat);
          const lon = parseFloat(data[0].lon);
          setMapCoords({ lat, lon });
        }
      })
      .catch(() => {});
  }, [salone.indirizzo]);

  // RECENSIONI
  const [recensioni, setRecensioni] = useState([]);
  const [mostraTutteRecensioni, setMostraTutteRecensioni] = useState(false);
  const [filtroStelle, setFiltroStelle] = useState(null);
  const recensioniMostrate = filtroStelle ? recensioni.filter(r => r.stelle === filtroStelle) : recensioni;
  const mediaStelle = recensioni.length > 0
    ? (recensioni.reduce((s, r) => s + r.stelle, 0) / recensioni.length).toFixed(1) : 0;

  // Form "Scrivi recensione"
  const [modalRecensioneAperto, setModalRecensioneAperto] = useState(false);
  const [nuovaRecensione, setNuovaRecensione] = useState({ nome: "", stelle: 5, testo: "" });
  const [recensioneInviata, setRecensioneInviata] = useState(false);

  const [erroreRecensione, setErroreRecensione] = useState("");

  const inviaRecensione = async () => {
    const testo = nuovaRecensione.testo.trim();
    const nome = nuovaRecensione.nome.trim();
    if (!testo || !nome || !salone.id) return;
    setErroreRecensione("");
    const dataTesto = new Date().toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" });
    // La recensione passa da una funzione protetta del database, che controlla voto, lunghezza e frequenza
    const { data: creata, error } = await supabase.rpc("aggiungi_recensione", {
      p_salone_id: salone.id, p_nome: nome, p_stelle: nuovaRecensione.stelle, p_testo: testo, p_data: dataTesto,
    });
    if (error || !creata) {
      const msg = error?.message || "";
      setErroreRecensione(/recensione_duplicata/.test(msg)
        ? "Questa recensione è già stata pubblicata."
        : /troppe_recensioni/.test(msg)
          ? "Ci sono già troppe recensioni in poco tempo. Riprova tra un po'."
          : "Non è stato possibile pubblicare la recensione. Riprova tra poco.");
      return;
    }
    setRecensioni([creata, ...recensioni]);
    setRecensioneInviata(true);
    setTimeout(() => { setModalRecensioneAperto(false); setRecensioneInviata(false); setNuovaRecensione({ nome: "", stelle: 5, testo: "" }); }, 2000);
  };

  // Configurazione dinamica in base al tipo di attività del salone
  const config = CONFIG_ATTIVITA[salone.tipoAttivita] || CONFIG_ATTIVITA.generico;
  const IconaAttivita = config.icona;

  const staff = [
    { id: 0, nome: "Chiunque disponibile", ruolo: "Primo disponibile", colore: "#9b96c8", foto: null },
    ...(salone.staff || []),
  ];

  // Genera slot da 5 min dagli orari reali del salone per il giorno scelto
  // Supporta fasce multiple con pausa (es. "08:00-12:00 15:00-20:00")
  const aperturaStraordinaria = (g) => {
    const ds = `${g.getFullYear()}-${String(g.getMonth()+1).padStart(2,"0")}-${String(g.getDate()).padStart(2,"0")}`;
    return (salone.apertureStraordinarie || []).find(a => a.giorno === ds);
  };

  const generaSlot = (dataScelta) => {
    if (!dataScelta || !salone.orari) return [];
    const chiavi = ["dom","lun","mar","mer","gio","ven","sab"];
    const chiave = chiavi[dataScelta.getDay()];
    const speciale = aperturaStraordinaria(dataScelta);
    const orarioGiorno = speciale ? (speciale.orario || `${speciale.dalle}-${speciale.alle}`) : salone.orari[chiave];
    if (!orarioGiorno || orarioGiorno === "Chiuso") return [];
    const fasce = orarioGiorno.trim().split(" ");
    const slots = [];
    for (const fascia of fasce) {
      const [inizio, fine] = fascia.split("-");
      if (!inizio || !fine) continue;
      const [hI, mI] = inizio.split(":").map(Number);
      const [hF, mF] = fine.split(":").map(Number);
      if (isNaN(hI) || isNaN(mI) || isNaN(hF) || isNaN(mF)) continue;
      let minuti = hI * 60 + mI;
      const fineMin = hF * 60 + mF;
      while (minuti < fineMin) {
        const h = String(Math.floor(minuti / 60)).padStart(2, "0");
        const m = String(minuti % 60).padStart(2, "0");
        slots.push(`${h}:${m}`);
        minuti += 5;
      }
    }
    return slots;
  };

  const orari = data ? generaSlot(data) : [];

  const chiavi = ["dom","lun","mar","mer","gio","ven","sab"];

  const isGiornoInFerie = (g) => {
    if (!salone.ferieAttive || !salone.ferieDal || !salone.ferieAl) return false;
    if (aperturaStraordinaria(g)) return false; // un'apertura speciale vince sulle ferie
    const d = new Date(g); d.setHours(0,0,0,0);
    const dal = new Date(salone.ferieDal); dal.setHours(0,0,0,0);
    const al = new Date(salone.ferieAl); al.setHours(23,59,59,999);
    return d >= dal && d <= al;
  };

  const chiusureDelGiorno = (g) => {
    if (!salone.chiusureTemporanee?.length) return [];
    const ds = `${g.getFullYear()}-${String(g.getMonth()+1).padStart(2,"0")}-${String(g.getDate()).padStart(2,"0")}`;
    return salone.chiusureTemporanee.filter(c => c.giorno === ds);
  };

  // Stato di apertura "adesso" (ora italiana): aperto / chiuso e quando apre o chiude.
  // Tiene conto di fasce multiple, aperture straordinarie, chiusure temporanee e ferie.
  const statoApertura = () => {
    if (!salone.orari) return null;
    const p = Object.fromEntries(new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" }).formatToParts(new Date()).map(x => [x.type, x.value]));
    const adesso = Number(p.hour) * 60 + Number(p.minute);
    const oggiRoma = new Date(Number(p.year), Number(p.month) - 1, Number(p.day), 12);
    const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
    const toMin = (t) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
    const nomiGiorno = ["domenica", "lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato"];
    const nomiMese = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
    const fasceDelGiorno = (g) => {
      if (isGiornoInFerie(g)) return [];
      const sp = aperturaStraordinaria(g);
      const orarioGiorno = sp ? (sp.orario || `${sp.dalle}-${sp.alle}`) : salone.orari[chiavi[g.getDay()]];
      if (!orarioGiorno || orarioGiorno === "Chiuso") return [];
      let pezzi = [];
      for (const f of orarioGiorno.trim().split(" ")) {
        const [i, e] = f.split("-");
        if (!i || !e) continue;
        const a = toMin(i), b = toMin(e);
        if (isNaN(a) || isNaN(b) || b <= a) continue;
        pezzi.push([a, b]);
      }
      for (const c of chiusureDelGiorno(g)) {
        const cd = toMin(c.dalle), ca = toMin(c.alle);
        if (isNaN(cd) || isNaN(ca)) continue;
        pezzi = pezzi.flatMap(([a, b]) => {
          if (ca <= a || cd >= b) return [[a, b]];
          const r = [];
          if (cd > a) r.push([a, cd]);
          if (ca < b) r.push([ca, b]);
          return r;
        });
      }
      return pezzi;
    };
    const fasceOggi = fasceDelGiorno(oggiRoma);
    const dentro = fasceOggi.find(([a, b]) => adesso >= a && adesso < b);
    if (dentro) return { tipo: "aperto", etichetta: "Aperto ora", testo: `chiude alle ${hhmm(dentro[1])}` };
    const prossima = fasceOggi.find(([a]) => a > adesso);
    if (prossima) return { tipo: "chiuso", etichetta: "Chiuso", testo: prossima === fasceOggi[0] ? `apre oggi alle ${hhmm(prossima[0])}` : `riapre alle ${hhmm(prossima[0])}` };
    const inFerie = isGiornoInFerie(oggiRoma);
    const etichetta = inFerie ? "In ferie" : (fasceOggi.length === 0 ? "Chiuso oggi" : "Chiuso");
    for (let n = 1; n <= 60; n++) {
      const g = new Date(oggiRoma);
      g.setDate(oggiRoma.getDate() + n);
      const f = fasceDelGiorno(g);
      if (f.length) {
        const quando = n === 1 ? "domani" : n <= 6 ? nomiGiorno[g.getDay()] : `il ${g.getDate()} ${nomiMese[g.getMonth()]}`;
        return { tipo: "chiuso", etichetta, testo: `riapre ${quando} alle ${hhmm(f[0][0])}` };
      }
    }
    return { tipo: "chiuso", etichetta, testo: null };
  };

  const isSlotInChiusura = (slot, chiusure) => {
    const [sh, sm] = slot.split(":").map(Number);
    const slotMin = sh * 60 + sm;
    return chiusure.some(c => {
      const [dh, dm] = c.dalle.split(":").map(Number);
      const [ah, am] = c.alle.split(":").map(Number);
      return slotMin >= dh * 60 + dm && slotMin < ah * 60 + am;
    });
  };

  const giorni = [];
  const oggi = new Date();
  let i = 0;
  const anticipoGiorniMap = { "2sett": 14, "1mese": 30, "2mesi": 60, "3mesi": 90 };
  const anticipoGiorni = anticipoGiorniMap[salone.prenotazioneAnticipo] || 30;
  while (i <= anticipoGiorni) {
    const g = new Date(oggi);
    g.setDate(oggi.getDate() + i);
    const chiave = chiavi[g.getDay()];
    const orarioGiorno = salone.orari?.[chiave];
    if ((orarioGiorno && orarioGiorno !== "Chiuso") || aperturaStraordinaria(g)) giorni.push(g);
    i++;
  }

  const fmtData = (d) => {
    const gs = ["Dom", "Lun", "Mar", "Mer", "Gio", "Ven", "Sab"];
    const ms = ["Gen", "Feb", "Mar", "Apr", "Mag", "Giu", "Lug", "Ago", "Set", "Ott", "Nov", "Dic"];
    return { gs: gs[d.getDay()], num: d.getDate(), mese: ms[d.getMonth()] };
  };

  const totale = serviziScelti.reduce((s, x) => s + x.prezzo, 0);
  const durataTotale = serviziScelti.reduce((s, x) => s + x.durata, 0);

  // Orari in cui i servizi scelti finirebbero dopo la chiusura (solo se il salone ha acceso la regola)
  const regolaChiusura = (() => {
    if (!salone.bloccoOrarioChiusura || !data || !salone.orari || durataTotale <= 0) return null;
    const speciale = aperturaStraordinaria(data);
    const orarioGiorno = speciale ? (speciale.orario || `${speciale.dalle}-${speciale.alle}`) : salone.orari[chiavi[data.getDay()]];
    if (!orarioGiorno || orarioGiorno === "Chiuso") return null;
    return limitiChiusura(orarioGiorno, orari, durataTotale);
  })();

  // Se cambiando i servizi l'orario già scelto non va più bene, viene tolto
  const oraOltreChiusura = !!(ora && regolaChiusura?.oltre.has(ora));
  useEffect(() => {
    if (oraOltreChiusura) setOra(null);
  }, [oraOltreChiusura]);

  // Inizializza Stripe quando il cliente sceglie "carta"
  useEffect(() => {
    if (paga !== "carta" || !salone.metodiPagamento?.stripe || totale <= 0) {
      if (paga !== "carta") {
        setStripeIntent(null); setStripeReady(false); setStripeError(null);
        stripeRef.current = null; elementsRef.current = null;
      }
      return;
    }
    if (stripeIntent) return; // già inizializzato
    setStripeLoading(true);
    setStripeError(null);
    fetch("/api/create-payment-intent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ salone_id: salone.id, amount: totale, servizi_ids: serviziScelti.map(x => x.id) }),
    })
      .then(r => r.json())
      .then(data => {
        if (data.error) { setStripeError(data.error); setStripeLoading(false); return; }
        setStripeIntent(data);
        setStripeLoading(false);
      })
      .catch(e => { setStripeError(e.message); setStripeLoading(false); });
  }, [paga, salone.id, totale]); // eslint-disable-line

  // Monta Stripe Payment Element dopo aver ricevuto il client_secret
  useEffect(() => {
    if (!stripeIntent) return;
    let mounted = true;
    const init = async () => {
      // Carica Stripe.js se non è ancora presente
      if (!window.Stripe) {
        await new Promise((res, rej) => {
          const s = document.createElement("script");
          s.src = "https://js.stripe.com/v3/";
          s.onload = res; s.onerror = rej;
          document.head.appendChild(s);
        });
      }
      if (!mounted) return;
      stripeRef.current = window.Stripe(stripeIntent.stripe_pk);
      const elements = stripeRef.current.elements({ clientSecret: stripeIntent.client_secret, locale: "it" });
      elementsRef.current = elements;
      const pe = elements.create("payment");
      pe.mount("#stripe-payment-element");
      pe.on("ready", () => { if (mounted) setStripeReady(true); });
    };
    init().catch(e => { if (mounted) setStripeError(e.message); });
    return () => { mounted = false; };
  }, [stripeIntent]);

  const reset = () => {
    setStep(0); setServiziScelti([]); setStaffScelto(null); setData(null); setOra(null);
    setNome(""); setTelefono(""); setEmail(""); setNote(""); setPaga(null);
    setStripeIntent(null); setStripeReady(false); setStripeError(null);
  };

  const toggleServizio = (s) => {
    setServiziScelti(serviziScelti.find(x => x.id === s.id)
      ? serviziScelti.filter(x => x.id !== s.id)
      : [...serviziScelti, s]);
  };

  // ORARI OCCUPATI — caricati da Supabase quando il cliente sceglie la data
  const [orariOccupati, setOrariOccupati] = useState([]);
  const [invioInCorso, setInvioInCorso] = useState(false);

  const caricaOrariOccupati = async (dataScelta, staffOverride) => {
    if (!salone.id) return;
    const dataStr = `${dataScelta.getFullYear()}-${String(dataScelta.getMonth()+1).padStart(2,"0")}-${String(dataScelta.getDate()).padStart(2,"0")}`;
    // Solo gli orari occupati (nessun dato dei clienti): funzione protetta lato database
    let { data: prenotazioniDb, error: errOccupati } = await supabase
      .rpc("orari_occupati", { p_salone_id: salone.id, p_data: dataStr });
    // Compatibilità: se la funzione non è ancora stata creata nel database, usa la lettura di prima
    if (errOccupati && errOccupati.code === "PGRST202") {
      const vecchia = await supabase
        .from("prenotazioni")
        .select("ora, servizio_id, durata_totale, pausa_totale, staff_id")
        .eq("salone_id", salone.id)
        .eq("data", dataStr)
        .neq("stato", "annullata");
      prenotazioniDb = vecchia.data;
    }

    if (!prenotazioniDb) return;

    const occupati = new Set();

    if (salone.bloccoSovrapposizione || salone.bloccoOccupato) {
      const slotList = generaSlot(dataScelta);
      const staffAttivo = staffOverride !== undefined ? staffOverride : staffScelto;
      const staffIdReale = staffAttivo?.id && staffAttivo.id !== 0 ? staffAttivo.id : null;
      // bloccoOccupato: filtra solo per quell'operatore (stretto)
      // bloccoSovrapposizione: filtra per quell'operatore + prenotazioni senza operatore (backward compat)
      const prenPerOccupato = staffIdReale ? prenotazioniDb.filter(p => p.staff_id === staffIdReale) : prenotazioniDb;
      const prenPerSovrap = staffIdReale ? prenotazioniDb.filter(p => p.staff_id === staffIdReale || p.staff_id === null) : prenotazioniDb;

      for (const slot of slotList) {
        const [sh, sm] = slot.split(":").map(Number);
        const slotMin = sh * 60 + sm;
        const contaPresenti = (lista, conPausa) => {
          let n = 0;
          for (const pren of lista) {
            const [ph, pm] = (pren.ora?.slice(0, 5) || "00:00").split(":").map(Number);
            const startMin = ph * 60 + pm;
            const endMin = startMin + (pren.durata_totale || 30) + (conPausa ? (pren.pausa_totale || 0) : 0);
            if (startMin <= slotMin && slotMin < endMin) n++;
          }
          return n;
        };
        // bloccoOccupato include anche la pausa impostata sui servizi (tempo di preparazione tra un cliente e l'altro)
        if (salone.bloccoOccupato && contaPresenti(prenPerOccupato, true) >= 1) occupati.add(slot);
        else if (salone.bloccoSovrapposizione && contaPresenti(prenPerSovrap, false) >= (salone.limiteSovrapposizione ?? 3)) occupati.add(slot);
      }
    }

    setOrariOccupati([...occupati]);
  };

  // SALVA PRENOTAZIONE su Supabase
  const inviaPrenotazione = async () => {
    setInvioInCorso(true);

    // Se il cliente ha scelto carta → prima conferma il pagamento Stripe
    if (paga === "carta" && stripeRef.current && elementsRef.current && totale > 0) {
      const { error: stripeErr } = await stripeRef.current.confirmPayment({
        elements: elementsRef.current,
        confirmParams: {},
        redirect: "if_required",
      });
      if (stripeErr) {
        setStripeError(stripeErr.message);
        setInvioInCorso(false);
        return;
      }
    }

    const dataStr = `${data.getFullYear()}-${String(data.getMonth()+1).padStart(2,"0")}-${String(data.getDate()).padStart(2,"0")}`;
    const durataTot = serviziScelti.reduce((s, x) => s + x.durata, 0);
    const pausaTot = serviziScelti.reduce((s, x) => s + (x.pausa || 0), 0);
    const nomiServizi = serviziScelti.map(x => x.nome).join(", ");
    // La prenotazione passa da una funzione del sito che controlla i dati e legge prezzi e durate dal database.
    // Se la funzione non è raggiungibile (errore del server), si usa la strada di prima: la prenotazione non si perde.
    const corpoPrenotazione = {
      salone_id: salone.id,
      servizio_id: serviziScelti[0]?.id || null,
      staff_id: staffScelto?.id || null,
      nome_cliente: nome,
      telefono_cliente: normalizzaTel(telefono),
      email_cliente: email,
      data: dataStr,
      ora: ora,
      stato: "confermato",
      durata_totale: durataTot,
      pausa_totale: pausaTot,
      nomi_servizi: nomiServizi,
      prezzo: totale,
      note: note || null,
      metodo_pagamento: paga || "salone",
      codice_bonifico: paga === "bonifico" ? codiceBonifico : null,
    };
    let error = null;
    let viaFunzione = false; // se vero, anche la scheda cliente è già stata aggiornata dal server
    try {
      const rPren = await fetch("/api/prenota", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...corpoPrenotazione, servizi_ids: serviziScelti.map(x => x.id), telefono_grezzo: telefono }),
      });
      if (rPren.status >= 500) throw new Error("server");
      if (!rPren.ok) {
        const j = await rPren.json().catch(() => ({}));
        error = { message: j.error || "Prenotazione non riuscita", mostra: true };
      } else {
        viaFunzione = true;
      }
    } catch (_) {
      ({ error } = await supabase.from("prenotazioni").insert(corpoPrenotazione));
    }
    if (!error) {
      // Invia email di conferma al cliente (fire-and-forget, non blocca il flusso)
      if (email) {
        const dataStr2 = `${data.getFullYear()}-${String(data.getMonth()+1).padStart(2,"0")}-${String(data.getDate()).padStart(2,"0")}`;
        fetch("/api/send-booking-email", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            salone_id: salone.id,
            emailCliente: email,
            emailTitolare: salone.email || null,
            nomeCliente: nome,
            telefonoCliente: telefono,
            nomeSalone: salone.nome,
            servizi: serviziScelti.map(x => x.nome).join(", "),
            data: dataStr2,
            ora: ora,
            staff: staffScelto?.nome || null,
            prezzo: totale,
            slugSalone: salone.slug,
            metodoPagamento: paga,
            iban: paga === "bonifico" ? (salone.metodiPagamento?.iban || null) : null,
            intestatario: paga === "bonifico" ? (salone.metodiPagamento?.intestatario || null) : null,
            codiceBonifico: paga === "bonifico" ? codiceBonifico : null,
          }),
        }).catch(() => {}); // ignora errori email, la prenotazione è già salvata
      }

      // Salva/aggiorna cliente in anagrafica: lo fa già il server; qui resta solo la strada di prima, se la funzione non ha risposto
      if (!viaFunzione) {
        const { data: esistente } = await supabase
          .from("clienti")
          .select("id, visite")
          .eq("salone_id", salone.id)
          .eq("telefono", telefono)
          .single();
        if (esistente) {
          await supabase.from("clienti").update({
            visite: (esistente.visite || 0) + 1,
            ultima_visita: dataStr,
            nome: nome,
            email: email || undefined,
          }).eq("id", esistente.id);
        } else {
          await supabase.from("clienti").insert({
            salone_id: salone.id,
            nome,
            telefono,
            email: email || null,
            visite: 1,
            ultima_visita: dataStr,
          });
        }
      }
      setStep(7);
    } else {
      alert(error?.mostra ? error.message : "Errore durante la prenotazione. Riprova.");
    }
    setInvioInCorso(false);
  };

  const puoAvanzare =
    (step === 1 && serviziScelti.length > 0) ||
    (step === 2 && staffScelto !== null) ||
    (step === 3 && data) ||
    (step === 4 && ora) ||
    (step === 5 && nome.trim() && telefono.trim() && email.trim()) ||
    (step === 6 && paga && (paga !== "carta" || stripeReady));

  // ── Meta tag dinamici per SEO e social sharing ──────────────────────────
  const metaTitle = salone.nome
    ? `${salone.nome} — Prenota online | Prenoty`
    : "Prenoty — Prenotazioni online";

  const metaDescription = (() => {
    if (!salone.nome) return "Prenoty — Software prenotazioni online per saloni, estetiste e professionisti.";
    const base = salone.descrizione
      ? salone.descrizione.slice(0, 120)
      : `Prenota il tuo appuntamento da ${salone.nome}${salone.indirizzo ? ` — ${salone.indirizzo}` : ""}`;
    return `${base}. Prenota online 24h su 24 con Prenoty.`.slice(0, 160);
  })();

  const metaImage = salone.copertina || salone.logo || "https://prenoty.com/laptopmockupsprenotyconombra.png";
  const canonicalUrl = `https://prenoty.com/${slug}`;
  // ─────────────────────────────────────────────────────────────────────────

  if (caricamento) return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#1a1730" }}>
      <div style={{ color: "#9b96c8", fontSize: 14 }}>Caricamento...</div>
    </div>
  );

  if (nonTrovato) return (
    <>
      <Helmet>
        <title>Salone non trovato | Prenoty</title>
        <meta name="robots" content="noindex, nofollow" />
      </Helmet>
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#1a1730", flexDirection: "column", gap: 16 }}>
        <div style={{ fontSize: 48 }}>🔍</div>
        <div style={{ color: "#fff", fontSize: 20, fontWeight: 600 }}>Salone non trovato</div>
        <div style={{ color: "#9b96c8", fontSize: 14 }}>Il link potrebbe essere errato o il salone non è più attivo.</div>
        <a href="https://prenoty.com" style={{ color: "#6c5ce7", fontSize: 14, marginTop: 8 }}>← Torna a Prenoty</a>
      </div>
    </>
  );

  // Account sospeso dall'admin, oppure prova scaduta senza pagamento e senza piano speciale concesso
  const accountSospeso = salone.stato_abbonamento === "sospeso";
  // Uso gratis concesso dall'admin: "a vita" sempre valido, a tempo valido finché la data non è passata
  const usoGratisValido = !!salone.piano_speciale && (salone.piano_speciale === "lifetime" || !salone.prova_scade_il || new Date(salone.prova_scade_il) >= new Date());
  const provaScadutaSenzaPagamento = !salone.abbonamento_attivo && !usoGratisValido && salone.prova_scade_il && new Date(salone.prova_scade_il) < new Date();
  if (accountSospeso || provaScadutaSenzaPagamento) return (
    <>
      <Helmet>
        <title>Prenotazioni non disponibili | Prenoty</title>
        <meta name="robots" content="noindex, nofollow" />
      </Helmet>
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#1a1730", flexDirection: "column", gap: 16, padding: 24, textAlign: "center" }}>
        <div style={{ fontSize: 48 }}>🚧</div>
        <div style={{ color: "#fff", fontSize: 20, fontWeight: 600 }}>Prenotazioni temporaneamente non disponibili</div>
        <div style={{ color: "#9b96c8", fontSize: 14, maxWidth: 320 }}>Questa attività non sta al momento accettando prenotazioni online. Riprova più tardi o contatta direttamente l'attività.</div>
        <a href="https://prenoty.com" style={{ color: "#6c5ce7", fontSize: 14, marginTop: 8 }}>← Torna a Prenoty</a>
      </div>
    </>
  );

  return (
    <>
    <Helmet>
      <title>{metaTitle}</title>
      <meta name="description" content={metaDescription} />
      <link rel="canonical" href={canonicalUrl} />
      <meta property="og:type" content="website" />
      <meta property="og:url" content={canonicalUrl} />
      <meta property="og:title" content={metaTitle} />
      <meta property="og:description" content={metaDescription} />
      <meta property="og:image" content={metaImage} />
      <meta property="og:locale" content="it_IT" />
      <meta property="og:site_name" content="Prenoty" />
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={metaTitle} />
      <meta name="twitter:description" content={metaDescription} />
      <meta name="twitter:image" content={metaImage} />
    </Helmet>
    <div className={"min-h-screen" + (step >= 1 && tema === "chiaro" ? " pren-flow" : "")} style={{ backgroundColor: tema === "chiaro" ? "#f3f3f6" : T.bg, fontFamily: "'DM Sans', 'Helvetica Neue', sans-serif", color: T.text }}>
      <style>{`@media (min-width:1024px){.pren-flow{background-color:#fff !important}.pren-flow header{background-color:rgba(255,255,255,.72) !important}}`}</style>
      {/* HEADER */}
      <header className="sticky top-0 z-10" style={{ ...vetroCard, borderRadius: 0, backgroundColor: tema === "chiaro" ? "rgba(243,243,246,.72)" : "rgba(28,26,53,.72)", ...(tema === "chiaro" ? { boxShadow: "none" } : {}) }}>
        <div className="max-w-2xl mx-auto px-6 py-4 flex items-center justify-between">

          {/* Aggiungi home — solo mobile */}
          <button
            onClick={() => setPwaModalAperto(true)}
            className="md:hidden flex items-center gap-2"
            style={{ ...vetroPill, padding: "7px 14px", color: T.textSoft, fontSize: 12 }}
          >
            <Smartphone style={{ width: 14, height: 14 }} />
            <span style={{ letterSpacing: "0.05em" }}>Aggiungi home</span>
          </button>

          {/* Icone destra: Condividi · Tema · Assistenza */}
          <div className="flex items-center gap-1 ml-auto">
            <button
              onClick={condividiSalone}
              title="Condividi"
              style={{ ...vetroCard, borderRadius: "50%", cursor: "pointer", width: 36, height: 36, display: "flex", alignItems: "center", justifyContent: "center", color: T.textSoft }}
            >
              <Share2 style={{ width: 15, height: 15 }} />
            </button>
            <button
              onClick={() => setTema(tema === "chiaro" ? "scuro" : "chiaro")}
              title={tema === "chiaro" ? "Tema scuro" : "Tema chiaro"}
              style={{ ...vetroCard, borderRadius: "50%", cursor: "pointer", width: 36, height: 36, display: "flex", alignItems: "center", justifyContent: "center", color: T.textSoft }}
            >
              {tema === "chiaro" ? (
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>
              ) : (
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>
              )}
            </button>
            <WhatsAppAssistenza tema={tema} numero={(salone.telefono || "").replace(/[^0-9]/g, "")} pubblico modalita="nav" stileNav={{ ...vetroCard, borderRadius: "50%" }} />
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-6 py-8 pb-32">
        {/* HOME */}
        {step === 0 && (
          <div className="space-y-8 pb-8">
            {/* HERO — Copertina, nome, rating, descrizione */}
            <div className="pb-2">
              {/* FOTO DI COPERTINA — proporzioni Facebook 820×312, contenuta nel container */}
              {salone.copertina ? (
                <div
                  className="relative w-full overflow-hidden"
                  style={{ aspectRatio: "820 / 312", borderRadius: 22, boxShadow: tema === "chiaro" ? "0 0 0 1px rgba(255,255,255,.8), 0 8px 22px rgba(108,92,231,.14)" : "0 0 0 1px rgba(255,255,255,.10), 0 8px 22px rgba(0,0,0,.35)" }}
                >
                  <img
                    src={salone.copertina}
                    alt={salone.nome}
                    className="w-full h-full object-cover"
                    style={{ objectPosition: `center ${salone.copertina_y}%` }}
                  />
                  <div className="absolute inset-0 pointer-events-none" style={{ borderRadius: 22, boxShadow: "inset 0 0 0 1px rgba(255,255,255,.55), inset 1.5px 3px 0 -2px rgba(255,255,255,.9)" }} />
                </div>
              ) : (
                <div className="mb-4" />
              )}

              {/* Logo centrato sovrapposto alla copertina */}
              <div className="flex justify-center" style={{ marginTop: salone.copertina ? -32 : 0, marginBottom: 12, position: "relative", zIndex: 1 }}>
                {salone.logo ? (
                  <img src={salone.logo} alt={salone.nome} className="w-16 h-16 rounded-2xl object-cover" style={{ boxShadow: `0 0 0 5px ${T.bg}` }} />
                ) : (
                  <div className="w-16 h-16 rounded-2xl flex items-center justify-center text-xl font-semibold" style={{ backgroundColor: T.accentSoft, color: T.accent, boxShadow: `0 0 0 5px ${T.bg}` }}>
                    {salone.nome.split(" ").map(n => n[0]).join("").slice(0, 2).toUpperCase()}
                  </div>
                )}
              </div>

              <div className="text-center">
                <h1 className="text-4xl mb-3 leading-tight">{salone.nome}</h1>

                {/* Rating stelle gialle */}
                {salone.mostraRecensioni && (
                  <div className="flex items-center justify-center gap-2 mb-4">
                    {recensioni.length > 0 && (
                      <span className="text-sm font-bold" style={{ color: "#f9ca24" }}>{mediaStelle}</span>
                    )}
                    <div className="flex">
                      {[1, 2, 3, 4, 5].map(n => (
                        <Star
                          key={n}
                          className="w-4 h-4"
                          style={{
                            fill: recensioni.length > 0 && n <= Math.round(parseFloat(mediaStelle)) ? "#f9ca24" : "transparent",
                            color: "#f9ca24",
                          }}
                        />
                      ))}
                    </div>
                    <span className="text-sm" style={{ color: T.textSoft }}>
                      {recensioni.length > 0 ? `${recensioni.length} recensioni` : "Nessuna recensione"}
                    </span>
                  </div>
                )}

                <p className="leading-relaxed text-sm text-left" style={{ color: T.textSoft }}>
                  {salone.descrizione}
                </p>

                {/* Indirizzo e orario di oggi, in tempo reale */}
                {(salone.indirizzo || salone.mostraOrari) && (() => {
                  const st = salone.mostraOrari ? statoApertura() : null;
                  return (
                    <div className="mt-4 flex flex-col items-start gap-2 text-sm text-left" style={{ color: T.text }}>
                      {salone.indirizzo && (
                        <a
                          href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(salone.indirizzo)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-start gap-2.5"
                          style={{ color: "inherit", textDecoration: "none" }}
                        >
                          <MapPin className="w-[18px] h-[18px] flex-shrink-0 mt-px" style={{ color: T.accent }} />
                          <span style={{ textDecoration: "underline dashed", textDecorationColor: T.accent, textUnderlineOffset: 4 }}>{salone.indirizzo}</span>
                        </a>
                      )}
                      {st && st.etichetta !== "In ferie" && (
                        <div className="flex items-center gap-2.5">
                          <Clock className="w-[18px] h-[18px] flex-shrink-0" style={{ color: T.accent }} />
                          <span>
                            <span className="font-medium" style={{ color: st.tipo === "aperto" ? "#00b894" : "#e5484d" }}>{st.etichetta}</span>
                            {st.testo && <span> · {st.testo}</span>}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Banner ferie — visibile solo finché la data di fine ferie non è passata */}
                {salone.ferieAttive && salone.ferieDal && salone.ferieAl && new Date(new Date(salone.ferieAl).setHours(23,59,59,999)) >= new Date() && (() => {
                  const dal = new Date(salone.ferieDal);
                  const al = new Date(salone.ferieAl);
                  const mesi = ["gennaio","febbraio","marzo","aprile","maggio","giugno","luglio","agosto","settembre","ottobre","novembre","dicembre"];
                  const riapre = new Date(al.getTime() + 86400000);
                  const stessoMese = dal.getMonth() === al.getMonth() && dal.getFullYear() === al.getFullYear();
                  const titolo = stessoMese
                    ? `In ferie dal ${dal.getDate()} al ${al.getDate()} ${mesi[al.getMonth()]}`
                    : `In ferie dal ${dal.getDate()} ${mesi[dal.getMonth()]} al ${al.getDate()} ${mesi[al.getMonth()]}`;
                  // Icona in base alla stagione del giorno di inizio ferie
                  const meseInizio = Number(String(salone.ferieDal).slice(5, 7));
                  const IconaStagione = [12, 1, 2].includes(meseInizio) ? Snowflake
                    : [3, 4, 5].includes(meseInizio) ? Flower2
                    : [6, 7, 8].includes(meseInizio) ? IconaOmbrellone
                    : Leaf;
                  return (
                    <div className="mt-6 mx-auto max-w-md p-4 text-left flex items-start gap-3" style={{ background: "linear-gradient(rgba(249,202,36,.30), rgba(249,202,36,.30)), #f4f3ff", border: "none", borderRadius: 16, backdropFilter: "blur(8px) saturate(150%)", WebkitBackdropFilter: "blur(8px) saturate(150%)", boxShadow: GLASS_SHADOW }}>
                      <div className="flex items-center justify-center flex-shrink-0" style={{ width: 38, height: 38, borderRadius: "50%", backgroundColor: "#f9ca24", color: "#4a3200", boxShadow: CERCHIO_SHADOW }}>
                        <IconaStagione className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="text-sm font-medium" style={{ color: "#4a3200" }}>{titolo}</div>
                        {salone.ferieMessaggio && <div className="text-xs mt-1" style={{ color: "#5a4200" }}>{salone.ferieMessaggio}</div>}
                        <div className="inline-block text-xs mt-2 px-2.5 py-1" style={{ backgroundColor: "rgba(249,202,36,.75)", color: "#4a3200", borderRadius: 20, boxShadow: "inset 0 1px 1px rgba(255,255,255,.7)" }}>Si riapre il {riapre.getDate()} {mesi[riapre.getMonth()]}</div>
                      </div>
                    </div>
                  );
                })()}

                {/* Banner aperture speciali — solo date future (vincono sulle ferie) */}
                {(() => {
                  const dOggi = new Date();
                  const oggiStr = `${dOggi.getFullYear()}-${String(dOggi.getMonth()+1).padStart(2,"0")}-${String(dOggi.getDate()).padStart(2,"0")}`;
                  const speciali = (salone.apertureStraordinarie || [])
                    .filter(a => a.giorno >= oggiStr)
                    .sort((a, b) => a.giorno.localeCompare(b.giorno));
                  if (speciali.length === 0) return null;
                  const gsEsteso = ["Domenica","Lunedì","Martedì","Mercoledì","Giovedì","Venerdì","Sabato"];
                  const ms = ["gennaio","febbraio","marzo","aprile","maggio","giugno","luglio","agosto","settembre","ottobre","novembre","dicembre"];
                  const orarioDi = (a) => (a.orario || `${a.dalle}-${a.alle}`).replace(/ /g, " · ");
                  return (
                    <div className="mt-4 mx-auto max-w-md p-4 text-left" style={{ background: "linear-gradient(rgba(108,92,231,.16), rgba(108,92,231,.16)), #f4f3ff", border: "none", borderRadius: 16, backdropFilter: "blur(8px) saturate(150%)", WebkitBackdropFilter: "blur(8px) saturate(150%)", boxShadow: GLASS_SHADOW }}>
                      <div className="flex items-center gap-3 mb-2">
                        <div className="flex items-center justify-center flex-shrink-0" style={{ width: 38, height: 38, borderRadius: "50%", backgroundColor: "#6c5ce7", color: "#fff", boxShadow: CERCHIO_SHADOW }}>
                          <CalendarPlus className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="text-sm font-medium" style={{ color: "#2b2470" }}>{speciali.length === 1 ? "Apertura speciale" : "Aperture speciali"}</div>
                          {speciali.length > 1 && <div className="text-xs" style={{ color: "#3d3494" }}>Apriamo anche nei giorni di solito chiusi</div>}
                        </div>
                      </div>
                      {speciali.map((a, i) => {
                        const d = new Date(a.giorno + "T00:00:00");
                        return (
                          <div key={a.id} className="flex justify-between gap-3 text-sm" style={{ padding: i === speciali.length - 1 ? "7px 0 0" : "7px 0", borderTop: "1px dashed rgba(43,36,112,.25)" }}>
                            <span className="font-medium" style={{ color: "#2b2470" }}>{gsEsteso[d.getDay()]} {d.getDate()} {ms[d.getMonth()]}</span>
                            <span className="text-right" style={{ color: "#3d3494" }}>{orarioDi(a)}</span>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}

                {/* CTA principale */}
                <button
                  onClick={() => setStep(1)}
                  className="mt-8 px-12 py-4 tracking-widest text-sm transition"
                  style={BTN_PRENOTA_STYLE}
                >
                  PRENOTA ORA
                </button>
              </div>
            </div>

            {/* GALLERIA (se attivata e ci sono foto) */}
            {salone.mostraGalleria && salone.galleria.length > 0 && (
              <div>
                <div className="text-base font-medium mb-3" style={{ color: T.text }}>Galleria</div>
                <div className="grid grid-cols-3 gap-2">
                  {(tutteLeGalleria ? salone.galleria : salone.galleria.slice(0, 6)).map((foto, i) => {
                    const fotoUrl = typeof foto === "string" ? foto : foto.url;
                    const fotoY = typeof foto === "object" ? (foto.y ?? 50) : 50;
                    return (
                      <div key={i} className="aspect-square overflow-hidden border cursor-pointer transition hover:opacity-80" style={{ borderColor: T.border }} onClick={() => setLightboxIndex(i)}>
                        <img src={fotoUrl} alt={`Foto ${i + 1}`} className="w-full h-full object-cover" style={{ objectPosition: `center ${fotoY}%` }} />
                      </div>
                    );
                  })}
                </div>
                {salone.galleria.length > 6 && (
                  <button
                    onClick={() => setTutteLeGalleria(!tutteLeGalleria)}
                    className="w-full mt-3 py-3 text-xs tracking-widest"
                    style={{ ...vetroPill, color: T.accent, letterSpacing: "0.15em" }}
                  >
                    {tutteLeGalleria ? "▲ NASCONDI FOTO" : `▼ VEDI TUTTE LE ${salone.galleria.length} FOTO`}
                  </button>
                )}
              </div>
            )}

            {/* LIGHTBOX — galleria navigabile (frecce, swipe, contatore) */}
            {lightboxIndex !== null && salone.galleria[lightboxIndex] && (
              <div
                onClick={chiudiLightbox}
                style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.94)", zIndex: 10000, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}
              >
                {/* Chiudi */}
                <button onClick={chiudiLightbox} style={{ position: "absolute", top: 20, right: 20, background: "rgba(255,255,255,0.15)", border: "none", color: "#fff", width: 42, height: 42, borderRadius: "50%", fontSize: 20, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 2 }}>✕</button>

                {/* Contatore */}
                {salone.galleria.length > 1 && (
                  <div style={{ position: "absolute", top: 28, left: 0, right: 0, textAlign: "center", color: "rgba(255,255,255,0.85)", fontSize: 14, fontWeight: 600, pointerEvents: "none" }}>
                    {lightboxIndex + 1} / {salone.galleria.length}
                  </div>
                )}

                {/* Freccia sinistra */}
                {salone.galleria.length > 1 && (
                  <button
                    onClick={(e) => { e.stopPropagation(); lightboxPrev(); }}
                    style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", background: "rgba(255,255,255,0.15)", border: "none", color: "#fff", width: 44, height: 44, borderRadius: "50%", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 2 }}
                    aria-label="Foto precedente"
                  >
                    <ArrowLeft size={22} />
                  </button>
                )}

                {/* Immagine + swipe */}
                <img
                  src={fotoUrlDa(salone.galleria[lightboxIndex])}
                  alt={`Foto ${lightboxIndex + 1}`}
                  onClick={(e) => e.stopPropagation()}
                  onTouchStart={(e) => { touchStartX.current = e.touches[0].clientX; }}
                  onTouchEnd={(e) => {
                    const dx = e.changedTouches[0].clientX - touchStartX.current;
                    if (dx > 50) lightboxPrev();
                    else if (dx < -50) lightboxNext();
                  }}
                  style={{ maxWidth: "100%", maxHeight: "85vh", objectFit: "contain", borderRadius: 8 }}
                />

                {/* Freccia destra */}
                {salone.galleria.length > 1 && (
                  <button
                    onClick={(e) => { e.stopPropagation(); lightboxNext(); }}
                    style={{ position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)", background: "rgba(255,255,255,0.15)", border: "none", color: "#fff", width: 44, height: 44, borderRadius: "50%", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 2 }}
                    aria-label="Foto successiva"
                  >
                    <ArrowRight size={22} />
                  </button>
                )}
              </div>
            )}

            {/* VISUALIZZATORE FOTO TEAM */}
            {teamFoto && (
              <div
                onClick={() => setTeamFoto(null)}
                style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.94)", zIndex: 10000, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 24 }}
              >
                <button onClick={() => setTeamFoto(null)} style={{ position: "absolute", top: 20, right: 20, background: "rgba(255,255,255,0.15)", border: "none", color: "#fff", width: 42, height: 42, borderRadius: "50%", fontSize: 20, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>✕</button>
                <div
                  onClick={(e) => e.stopPropagation()}
                  style={{ width: "min(78vw, 340px)", height: "min(78vw, 340px)", borderRadius: "50%", overflow: "hidden", border: `4px solid ${teamFoto.colore || "#6c5ce7"}`, boxShadow: "0 12px 48px rgba(0,0,0,0.5)" }}
                >
                  <img src={teamFoto.url} alt={teamFoto.nome} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                </div>
                <div style={{ textAlign: "center", marginTop: 20 }}>
                  <div style={{ color: "#fff", fontSize: 20, fontWeight: 600 }}>{teamFoto.nome}</div>
                  {teamFoto.ruolo && <div style={{ color: "rgba(255,255,255,0.6)", fontSize: 14, marginTop: 2 }}>{teamFoto.ruolo}</div>}
                </div>
              </div>
            )}

            {/* SERVIZI (anteprima rapida) */}
            <div>
              <div className="text-base font-medium mb-3" style={{ color: T.text }}>I nostri servizi</div>
              <div className="space-y-2">
                {servizi.slice(0, 4).map(s => (
                  <div
                    key={s.id}
                    className="p-4 flex items-center justify-between"
                    style={vetroCard}
                  >
                    <div>
                      <div className="text-sm">{s.nome}</div>
                      <div className="text-xs mt-0.5" style={{ color: T.textMuted }}>{s.durata} min</div>
                      {s.nota && <div className="text-xs mt-1" style={{ color: T.textSoft, fontStyle: "italic" }}>{s.nota}</div>}
                    </div>
                    <div className="text-sm" style={{ color: T.accent }}>€{s.prezzo}</div>
                  </div>
                ))}
                {servizi.length > 4 && (
                  <button
                    onClick={() => setStep(1)}
                    className="w-full p-3 text-xs tracking-widest transition"
                    style={{ ...vetroPill, color: T.textSoft, letterSpacing: "0.15em" }}
                  >
                    VEDI TUTTI I {servizi.length} SERVIZI →
                  </button>
                )}
              </div>
            </div>

            {/* TEAM */}
            {staff.filter(s => s.id !== 0).length > 0 && (
              <div>
                <div className="text-base font-medium mb-3" style={{ color: T.text }}>Team</div>
                <div className="grid grid-cols-3 gap-2">
                  {staff.filter(s => s.id !== 0).map(s => (
                    <div
                      key={s.id}
                      className="p-3 text-center"
                      style={vetroCard}
                    >
                      {s.foto ? (
                        <div
                          className="w-14 h-14 rounded-full mx-auto mb-2 overflow-hidden border-2 cursor-pointer transition hover:opacity-80"
                          style={{ borderColor: s.colore }}
                          onClick={() => setTeamFoto({ url: s.foto, nome: s.nome, ruolo: s.ruolo, colore: s.colore })}
                        >
                          <img src={s.foto} alt={s.nome} className="w-full h-full object-cover" />
                        </div>
                      ) : (
                        <div className="w-14 h-14 rounded-full mx-auto mb-2 flex items-center justify-center text-white text-sm" style={{ backgroundColor: s.colore }}>
                          {s.nome.split(" ").map(n => n[0]).join("").slice(0, 2)}
                        </div>
                      )}
                      <div className="text-xs">{s.nome.split(" ")[0]}</div>
                      <div className="text-xs mt-0.5" style={{ color: T.textMuted }}>{s.ruolo}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* CONTATTI */}
            <div>
              <div className="text-base font-medium mb-3" style={{ color: T.text }}>Contatti</div>
              <div className="space-y-2">
                {salone.telefono && (
                  <a href={`tel:${salone.telefono}`} className="py-3 px-4 flex items-center gap-3 transition hover:opacity-80" style={vetroCard}>
                    <span className="flex items-center justify-center flex-shrink-0" style={{ width: 30, height: 30, borderRadius: "50%", backgroundColor: T.accentSoft }}><Phone className="w-4 h-4" style={{ color: T.accent }} /></span>
                    <span className="text-sm">{salone.telefono}</span>
                  </a>
                )}
                {salone.email && (
                  <a href={`mailto:${salone.email}`} className="py-3 px-4 flex items-center gap-3 transition hover:opacity-80" style={vetroCard}>
                    <span className="flex items-center justify-center flex-shrink-0" style={{ width: 30, height: 30, borderRadius: "50%", backgroundColor: T.accentSoft }}><Mail className="w-4 h-4" style={{ color: T.accent }} /></span>
                    <span className="text-sm">{salone.email}</span>
                  </a>
                )}
                {salone.social?.sito && (
                  <a href={salone.social.sito} target="_blank" rel="noopener noreferrer" className="py-3 px-4 flex items-center gap-3 transition hover:opacity-80" style={vetroCard}>
                    <span className="flex items-center justify-center flex-shrink-0" style={{ width: 30, height: 30, borderRadius: "50%", backgroundColor: T.accentSoft }}><Globe className="w-4 h-4" style={{ color: T.accent }} /></span>
                    <span className="text-sm">{salone.social.sito.replace(/^https?:\/\//, "")}</span>
                  </a>
                )}
              </div>
            </div>

            {/* SOCIAL (se attivati — senza icona sito che è già in Contatti) */}
            {salone.mostraSocial && (salone.social?.instagram || salone.social?.facebook || salone.social?.tiktok) && (
              <div>
                <div className="text-base font-medium mb-3" style={{ color: T.text }}>Social</div>
                <div className="flex gap-3 justify-center">
                  {salone.social.instagram && (
                    <a href={salone.social.instagram} target="_blank" rel="noopener noreferrer" className="w-12 h-12 flex items-center justify-center transition hover:opacity-70" style={{ ...vetroCard, borderRadius: "50%", color: T.text }}>
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/></svg>
                    </a>
                  )}
                  {salone.social.facebook && (
                    <a href={salone.social.facebook} target="_blank" rel="noopener noreferrer" className="w-12 h-12 flex items-center justify-center transition hover:opacity-70" style={{ ...vetroCard, borderRadius: "50%", color: T.text }}>
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/></svg>
                    </a>
                  )}
                  {salone.social.tiktok && (
                    <a href={salone.social.tiktok} target="_blank" rel="noopener noreferrer" className="w-12 h-12 flex items-center justify-center transition hover:opacity-70" style={{ ...vetroCard, borderRadius: "50%", color: T.text }}>
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M19.59 6.69a4.83 4.83 0 01-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 01-2.88 2.5 2.89 2.89 0 01-2.89-2.89 2.89 2.89 0 012.89-2.89c.28 0 .54.04.79.1V9.01a6.27 6.27 0 00-.79-.05 6.34 6.34 0 00-6.34 6.34 6.34 6.34 0 006.34 6.34 6.34 6.34 0 006.33-6.34V8.69a8.18 8.18 0 004.78 1.52V6.77a4.85 4.85 0 01-1.01-.08z"/></svg>
                    </a>
                  )}
                </div>
              </div>
            )}

            {salone.mostraMappa && salone.indirizzo && (
              <div>
                <div className="text-base font-medium mb-3" style={{ color: T.text }}>Dove siamo</div>
                <div className="overflow-hidden" style={vetroCard}>
                  <div className="aspect-video w-full bg-gray-100 relative">
                    {mapCoords ? (
                      <iframe
                        title="Mappa salone"
                        width="100%"
                        height="100%"
                        style={{ border: 0, filter: tema === "scuro" ? "invert(0.9) hue-rotate(180deg)" : "none" }}
                        src={`https://www.openstreetmap.org/export/embed.html?bbox=${mapCoords.lon - 0.005},${mapCoords.lat - 0.003},${mapCoords.lon + 0.005},${mapCoords.lat + 0.003}&layer=mapnik&marker=${mapCoords.lat},${mapCoords.lon}`}
                        loading="lazy"
                      />
                    ) : (
                      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: T.accentSoft, color: T.textMuted, fontSize: 13 }}>
                        Caricamento mappa...
                      </div>
                    )}
                  </div>
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(salone.indirizzo)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ display: "flex", padding: "16px", alignItems: "center", gap: 12, textDecoration: "none", color: "inherit" }}
                  >
                    <MapPin className="w-4 h-4 flex-shrink-0" style={{ color: T.accent }} />
                    <div className="flex-1">
                      <div className="text-sm">{salone.indirizzo}</div>
                      <div className="text-xs mt-0.5" style={{ color: T.accent }}>Apri in Google Maps →</div>
                    </div>
                  </a>
                </div>
              </div>
            )}

            {/* RECENSIONI (se attivate) */}
            {salone.mostraRecensioni && recensioni.length > 0 && (
              <div>
                <div className="text-base font-medium mb-3" style={{ color: T.text }}>Recensioni</div>
                <div className="p-4 mb-3 flex items-center gap-4" style={vetroCard}>
                  <div className="shrink-0">
                    <div style={{ fontSize: 52, lineHeight: 1, fontWeight: 500, color: T.text }}>{String(mediaStelle).replace(".", ",")}</div>
                    <div className="flex mt-2">
                      {[1, 2, 3, 4, 5].map(n => (
                        <Star
                          key={n}
                          className="w-5 h-5"
                          style={{ fill: n <= Math.round(parseFloat(mediaStelle)) ? "#f9ca24" : "transparent", color: "#f9ca24" }}
                        />
                      ))}
                    </div>
                    <div className="text-xs mt-1.5" style={{ color: T.textMuted }}>{recensioni.length} recensioni</div>
                  </div>
                  <div className="flex-1">
                    <div className="text-xs mb-1 px-1.5" style={{ color: T.textMuted }}>Tocca una riga per filtrare</div>
                    {[5, 4, 3, 2, 1].map(n => {
                      const quante = recensioni.filter(r => r.stelle === n).length;
                      return (
                        <button
                          type="button"
                          key={n}
                          disabled={quante === 0}
                          onClick={() => { setFiltroStelle(filtroStelle === n ? null : n); setMostraTutteRecensioni(false); }}
                          className="flex items-center gap-2 text-xs w-full my-0.5 px-1.5 py-1.5"
                          style={{ color: T.textSoft, borderRadius: 8, backgroundColor: filtroStelle === n ? (tema === "chiaro" ? "rgba(108,92,231,.12)" : "rgba(162,155,254,.2)") : "transparent", cursor: quante === 0 ? "default" : "pointer", opacity: quante === 0 ? 0.7 : 1 }}
                        >
                          <span style={{ width: 10, textAlign: "right" }}>{n}</span>
                          <div className="flex-1 overflow-hidden" style={{ height: 8, borderRadius: 999, backgroundColor: tema === "chiaro" ? "#e0dcff" : "rgba(162,155,254,.2)" }}>
                            <div style={{ height: "100%", width: `${(quante / recensioni.length) * 100}%`, backgroundColor: "#f9ca24", borderRadius: 999 }} />
                          </div>
                          <span style={{ width: 14, textAlign: "right" }}>{quante}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
                {filtroStelle && (
                  <div className="flex items-center justify-between text-xs mb-3 px-1" style={{ color: T.textSoft }}>
                    <span>{recensioniMostrate.length} {recensioniMostrate.length === 1 ? "recensione" : "recensioni"} da {filtroStelle} {filtroStelle === 1 ? "stella" : "stelle"}</span>
                    <button type="button" onClick={() => { setFiltroStelle(null); setMostraTutteRecensioni(false); }} style={{ color: T.accent, fontWeight: 500 }}>Mostra tutte</button>
                  </div>
                )}
                <div className="space-y-3">
                  {recensioniMostrate.slice(0, mostraTutteRecensioni ? recensioniMostrate.length : 3).map(r => (
                    <div key={r.id} className="p-4" style={vetroCard}>
                      <div className="flex items-center justify-between mb-2">
                        <div className="text-sm">{r.nome}</div>
                        <div className="flex">
                          {[1, 2, 3, 4, 5].map(n => (
                            <Star
                              key={n}
                              className="w-3 h-3"
                              style={{ fill: n <= r.stelle ? "#f9ca24" : "transparent", color: "#f9ca24" }}
                            />
                          ))}
                        </div>
                      </div>
                      <p className="text-sm leading-relaxed" style={{ color: T.textSoft }}>{r.testo}</p>
                      <div className="text-xs mt-2" style={{ color: T.textMuted }}>{r.data}</div>
                      {r.rispostaProprietario && (
                        <div className="mt-3 px-3 py-2.5" style={{ borderRadius: 10, backgroundColor: tema === "chiaro" ? "rgba(108,92,231,.08)" : "rgba(162,155,254,.14)" }}>
                          <div className="text-xs font-semibold mb-1" style={{ color: T.accent }}>Risposta del titolare</div>
                          <p className="text-sm leading-relaxed" style={{ color: T.textSoft }}>{r.rispostaProprietario}</p>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
                {recensioniMostrate.length > 3 && (
                  <button
                    onClick={() => setMostraTutteRecensioni(v => !v)}
                    className="w-full mt-3 py-3 tracking-widest text-xs transition flex items-center justify-center gap-2"
                    style={{ ...vetroPill, color: T.accent, letterSpacing: "0.12em" }}
                  >
                    {mostraTutteRecensioni
                      ? "▲ MOSTRA MENO"
                      : `▼ VEDI TUTTE LE ${recensioniMostrate.length} RECENSIONI`}
                  </button>
                )}
                <button
                  onClick={() => setModalRecensioneAperto(true)}
                  className="w-full mt-3 py-3 tracking-widest text-xs transition flex items-center justify-center gap-2"
                  style={{ ...vetroPill, color: T.text, letterSpacing: "0.15em" }}
                >
                  <Star className="w-3 h-3" /> SCRIVI UNA RECENSIONE
                </button>
              </div>
            )}

            {salone.mostraRecensioni && recensioni.length === 0 && (
              <div>
                <div className="text-base font-medium mb-3" style={{ color: T.text }}>Recensioni</div>
                <div className="p-6 text-center" style={vetroCard}>
                  <Star className="w-6 h-6 mx-auto mb-2" style={{ color: T.textMuted }} />
                  <p className="text-sm" style={{ color: T.textSoft }}>Nessuna recensione ancora. Sii il primo a lasciarne una!</p>
                  <button
                    onClick={() => setModalRecensioneAperto(true)}
                    className="mt-3 px-6 py-2 tracking-widest text-xs"
                    style={{ backgroundColor: "#6c5ce7", color: "#fff", letterSpacing: "0.15em", borderRadius: 999 }}
                  >
                    SCRIVI LA PRIMA RECENSIONE
                  </button>
                </div>
              </div>
            )}

            {/* ORARI (se attivati) */}
            {salone.mostraOrari && (
              <div>
                <div className="text-base font-medium mb-3" style={{ color: T.text }}>Orari di apertura</div>
                <div className="p-4" style={vetroCard}>
                  {["lun","mar","mer","gio","ven","sab","dom"].map((giorno) => {
                    const orario = salone.orari?.[giorno] || "Chiuso";
                    return (
                      <div key={giorno} className="flex items-center justify-between py-1.5 text-sm">
                        <span className="capitalize">{giorno}</span>
                        <span style={{ color: orario === "Chiuso" ? T.textMuted : T.text }}>{orario}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* CTA finale (per chi scrolla fino in fondo) */}
            <div className="text-center pt-4">
              <button
                onClick={() => setStep(1)}
                className="px-12 py-4 tracking-widest text-sm transition"
                style={BTN_PRENOTA_STYLE}
              >
                PRENOTA ORA
              </button>
            </div>
          </div>
        )}

        {/* STEP INDICATOR */}
        {step >= 1 && step <= 6 && (
          <div className="flex items-center justify-center gap-2 mb-8">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div
                key={n}
                className="h-1 rounded-full transition-all"
                style={{
                  width: step === n ? "28px" : "14px",
                  backgroundColor: step >= n ? T.accent : T.border,
                }}
              />
            ))}
          </div>
        )}

        {/* STEP 1: SERVIZI (multi-select) */}
        {step === 1 && (
          <div>
            <h3 className="text-2xl mb-2">Scegli i servizi</h3>
            <p className="text-sm mb-6" style={{ color: T.textSoft }}>Puoi selezionarne più di uno</p>
            <div className="space-y-3">
              {servizi.map((s) => {
                const sel = serviziScelti.find(x => x.id === s.id);
                return (
                  <button
                    key={s.id}
                    onClick={() => toggleServizio(s)}
                    className="w-full text-left p-5 border transition"
                    style={{
                      borderRadius: 16,
                      boxShadow: tema === "chiaro" ? "0 2px 8px rgba(108,92,231,.08)" : "none",
                      backgroundColor: sel ? T.accentSoft : T.card,
                      borderColor: sel ? T.accent : T.border,
                      borderWidth: sel ? "2px" : "1px",
                    }}
                  >
                    <div className="flex justify-between items-center">
                      <div className="flex items-center gap-3">
                        <div className="w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0" style={{ borderColor: sel ? T.accent : T.borderStrong, backgroundColor: sel ? T.accent : "transparent" }}>
                          {sel && <Check className="w-3 h-3 text-white" />}
                        </div>
                        <div>
                          <div className="text-lg">{s.nome}</div>
                          <div className="text-xs mt-1 flex items-center gap-1" style={{ color: T.textMuted }}>
                            <Clock className="w-3 h-3" /> {s.durata} min
                          </div>
                          {s.nota && (
                            <div className="text-xs mt-1" style={{ color: T.textSoft, fontStyle: "italic" }}>{s.nota}</div>
                          )}
                        </div>
                      </div>
                      <div className="text-xl" style={{ color: T.accent }}>€{s.prezzo}</div>
                    </div>
                  </button>
                );
              })}
            </div>
            {serviziScelti.length > 0 && (
              <div className="mt-6 p-4 border" style={{ backgroundColor: T.card, borderColor: T.accent, borderRadius: 16 }}>
                <div className="flex justify-between items-center">
                  <div className="text-sm" style={{ color: T.textSoft }}>
                    {serviziScelti.length} {serviziScelti.length === 1 ? "servizio" : "servizi"} · {durataTotale} min
                  </div>
                  <div className="text-xl" style={{ color: T.accent }}>€{totale}</div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* STEP 2: STAFF */}
        {step === 2 && (
          <div>
            <h3 className="text-2xl mb-2">Scegli il tuo stylist</h3>
            <p className="text-sm mb-6" style={{ color: T.textSoft }}>Oppure lascia che sia il salone ad assegnarne uno</p>
            <div className="space-y-3">
              {staff.map((s) => {
                const sel = staffScelto?.id === s.id;
                return (
                  <button
                    key={s.id}
                    onClick={() => { setStaffScelto(s); setOra(null); if (data) caricaOrariOccupati(data, s); }}
                    className="w-full flex items-center gap-4 p-4 border transition text-left"
                    style={{
                      borderRadius: 16,
                      boxShadow: tema === "chiaro" ? "0 2px 8px rgba(108,92,231,.08)" : "none",
                      backgroundColor: sel ? T.accentSoft : T.card,
                      borderColor: sel ? T.accent : T.border,
                      borderWidth: sel ? "2px" : "1px",
                    }}
                  >
                    <div className="w-12 h-12 rounded-full flex items-center justify-center text-white flex-shrink-0 overflow-hidden" style={{ backgroundColor: s.foto ? "transparent" : s.colore }}>
                      {s.foto ? (
                        <img src={s.foto} alt={s.nome} className="w-full h-full object-cover" />
                      ) : s.id === 0 ? (
                        <User className="w-5 h-5" />
                      ) : (
                        s.nome.split(" ").map(n => n[0]).join("")
                      )}
                    </div>
                    <div className="flex-1">
                      <div>{s.nome}</div>
                      <div className="text-xs" style={{ color: T.textMuted }}>{s.ruolo}</div>
                    </div>
                    {s.rating && (
                      <div className="flex items-center gap-1 text-sm" style={{ color: T.accent }}>
                        <Star className="w-3 h-3 fill-current" />
                        {s.rating}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* STEP 3: DATA */}
        {step === 3 && (
          <div>
            <h3 className="text-2xl mb-2">Scegli il giorno</h3>
            <p className="text-sm mb-6" style={{ color: T.textSoft }}>Prossime date disponibili</p>
            <div className="grid grid-cols-4 gap-3">
              {giorni.map((g, idx) => {
                const f = fmtData(g);
                const sel = data && data.toDateString() === g.toDateString();
                const inFerie = isGiornoInFerie(g);
                return (
                  <button
                    key={idx}
                    onClick={() => { if (!inFerie) { setData(g); setOra(null); caricaOrariOccupati(g); } }}
                    disabled={inFerie}
                    className="p-3 border text-center transition"
                    style={{
                      borderRadius: 12,
                      backgroundColor: inFerie ? "#fdecea" : sel ? T.accentSoft : T.card,
                      borderColor: inFerie ? "#e24b4a" : sel ? T.accent : T.border,
                      borderWidth: sel ? "2px" : "1px",
                      opacity: inFerie ? 0.6 : 1,
                      cursor: inFerie ? "not-allowed" : "pointer",
                    }}
                  >
                    <div className="text-xs tracking-wider" style={{ color: inFerie ? "#e24b4a" : T.textMuted }}>{f.gs.toUpperCase()}</div>
                    <div className="text-2xl my-1" style={{ color: inFerie ? "#e24b4a" : T.text, textDecoration: inFerie ? "line-through" : "none" }}>{f.num}</div>
                    <div className="text-xs" style={{ color: inFerie ? "#e24b4a" : T.textMuted }}>{inFerie ? "Ferie" : f.mese}</div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* STEP 4: ORA */}
        {step === 4 && (
          <div>
            <h3 className="text-2xl mb-2">Scegli l'orario</h3>
            <p className="text-sm mb-6" style={{ color: T.textSoft }}>Orari disponibili</p>
            {(() => {
              const chiusure = data ? chiusureDelGiorno(data) : [];
              if (chiusure.length > 0) {
                return chiusure.map(c => (
                  <div key={c.id} className="mb-4 p-3 text-sm" style={{ backgroundColor: "#f9ca24", border: "1px solid #e0b400", borderRadius: 6, color: "#5a4200" }}>
                    Chiusura temporanea {c.dalle} – {c.alle}{c.motivo ? ` · ${c.motivo}` : ""}. Le prenotazioni si riaprono alle {c.alle}.
                  </div>
                ));
              }
              return null;
            })()}
            {regolaChiusura && regolaChiusura.oltre.size > 0 && (() => {
              const tagliate = regolaChiusura.chiusure.filter(c => c.tagliata);
              const nessuno = regolaChiusura.chiusure.every(c => !c.ultimo);
              return (
                <div className="mb-4 p-3 text-sm" style={{ backgroundColor: T.accentSoft, border: `1px solid ${T.accent}`, borderRadius: 12, color: T.text }}>
                  {nessuno
                    ? `I servizi scelti (${durataTotale} min) durano più dell'orario di apertura di questo giorno. Scegli un altro giorno o meno servizi.`
                    : tagliate.length === 1 && tagliate[0].ultimo
                      ? `Chiudiamo alle ${tagliate[0].chiusura}: per i servizi scelti (${durataTotale} min) l'ultimo orario è alle ${tagliate[0].ultimo}.`
                      : `Per i servizi scelti (${durataTotale} min): ${tagliate.map(c => c.ultimo ? `ultimo orario ${c.ultimo} (chiusura ${c.chiusura})` : `non c'è tempo prima delle ${c.chiusura}`).join(" · ")}.`}
                </div>
              );
            })()}
            <div className="grid grid-cols-4 gap-3">
              {orari.map((o) => {
                const sel = ora === o;
                const chiusure = data ? chiusureDelGiorno(data) : [];
                const inChiusura = isSlotInChiusura(o, chiusure);
                const occupato = orariOccupati.includes(o) || inChiusura || !!regolaChiusura?.oltre.has(o);
                return (
                  <button
                    key={o}
                    onClick={() => !occupato && setOra(o)}
                    disabled={occupato}
                    className="py-3 border text-center transition"
                    style={{
                      borderRadius: 12,
                      backgroundColor: inChiusura ? "#fff8e1" : occupato ? T.bg : sel ? T.accentSoft : T.card,
                      borderColor: inChiusura ? "#f9c74f" : occupato ? T.border : sel ? T.accent : T.border,
                      borderWidth: sel ? "2px" : "1px",
                      color: inChiusura ? "#c0712a" : occupato ? T.textMuted : T.text,
                      textDecoration: occupato ? "line-through" : "none",
                      cursor: occupato ? "not-allowed" : "pointer",
                      opacity: occupato ? 0.6 : 1,
                    }}
                  >
                    {o}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* STEP 5: DATI */}
        {step === 5 && (
          <div>
            <h3 className="text-2xl mb-2">I tuoi dati</h3>
            <p className="text-sm mb-6" style={{ color: T.textSoft }}>Ci servono per confermare l'appuntamento</p>
            <div className="space-y-4">
              <div>
                <label className="text-xs tracking-widest" style={{ color: T.textMuted }}>NOME E COGNOME *</label>
                <input type="text" value={nome} onChange={(e) => setNome(e.target.value)} className="w-full mt-2 p-4 border outline-none" style={{ backgroundColor: T.card, borderColor: T.border, color: T.text, borderRadius: 8 }} placeholder="Mario Rossi" />
              </div>
              <div>
                <label className="text-xs tracking-widest" style={{ color: T.textMuted }}>TELEFONO *</label>
                <input type="tel" value={telefono} onChange={(e) => setTelefono(e.target.value)} className="w-full mt-2 p-4 border outline-none" style={{ backgroundColor: T.card, borderColor: T.border, color: T.text, borderRadius: 8 }} placeholder="+39 333 1234567" />
              </div>
              <div>
                <label className="text-xs tracking-widest" style={{ color: T.textMuted }}>EMAIL *</label>
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full mt-2 p-4 border outline-none" style={{ backgroundColor: T.card, borderColor: T.border, color: T.text, borderRadius: 8 }} placeholder="mario@email.it" />
                <div className="text-xs mt-2" style={{ color: T.textMuted }}>Ti invieremo la conferma e il promemoria qui</div>
              </div>
              <div>
                <label className="text-xs tracking-widest" style={{ color: T.textMuted }}>NOTE (opzionale)</label>
                <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} className="w-full mt-2 p-4 border outline-none resize-none" style={{ backgroundColor: T.card, borderColor: T.border, color: T.text, borderRadius: 8 }} placeholder="Es. allergie, preferenze particolari..." />
              </div>
            </div>
          </div>
        )}

        {/* STEP 6: PAGAMENTO */}
        {step === 6 && (
          <div>
            <h3 className="text-2xl mb-2">Pagamento</h3>
            <p className="text-sm mb-6" style={{ color: T.textSoft }}>Scegli come pagare</p>

            {/* RIEPILOGO */}
            <div className="p-5 border mb-6" style={{ backgroundColor: T.card, borderColor: T.border, borderRadius: 16, boxShadow: tema === "chiaro" ? "0 2px 8px rgba(108,92,231,.08)" : "none" }}>
              <div className="text-xs tracking-widest mb-3" style={{ color: T.textMuted }}>RIEPILOGO</div>
              {serviziScelti.map(s => (
                <div key={s.id} className="flex justify-between py-1 text-sm">
                  <span style={{ color: T.textSoft }}>{s.nome}</span>
                  <span>€{s.prezzo}</span>
                </div>
              ))}
              <div className="border-t mt-2 pt-2 flex justify-between" style={{ borderColor: T.border }}>
                <span className="text-sm" style={{ color: T.textSoft }}>Totale</span>
                <span className="text-lg" style={{ color: T.accent }}>€{totale}</span>
              </div>
              <div className="text-xs mt-3 pt-3 border-t" style={{ color: T.textMuted, borderColor: T.border }}>
                {data && fmtData(data).gs} {data?.getDate()} {data && fmtData(data).mese} · ore {ora} · {staffScelto?.nome}
              </div>
            </div>

            <div className="space-y-3">
              {/* Carta di credito via Stripe */}
              {salone.metodiPagamento.stripe && (
                <button
                  onClick={() => setPaga("carta")}
                  className="w-full p-5 border text-left transition"
                  style={{
                    borderRadius: 16,
                    boxShadow: tema === "chiaro" ? "0 2px 8px rgba(108,92,231,.08)" : "none",
                    backgroundColor: paga === "carta" ? T.accentSoft : T.card,
                    borderColor: paga === "carta" ? T.accent : T.border,
                    borderWidth: paga === "carta" ? "2px" : "1px",
                  }}
                >
                  <div className="flex items-center gap-3">
                    <CreditCard className="w-5 h-5" style={{ color: T.accent }} />
                    <div>
                      <div>Carta di credito/debito</div>
                      <div className="text-xs mt-1" style={{ color: T.textMuted }}>Visa, Mastercard, Amex</div>
                    </div>
                  </div>
                </button>
              )}

              {/* Bonifico */}
              {salone.metodiPagamento.bonifico && (
                <button
                  onClick={() => {
                    setPaga("bonifico");
                    if (!codiceBonifico) {
                      const now = new Date();
                      const giorno = String(now.getDate()).padStart(2, "0");
                      const mese = String(now.getMonth() + 1).padStart(2, "0");
                      const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
                      setCodiceBonifico(`PRE-${giorno}${mese}-${rand}`);
                    }
                  }}
                  className="w-full p-5 border text-left transition"
                  style={{
                    borderRadius: 16,
                    boxShadow: tema === "chiaro" ? "0 2px 8px rgba(108,92,231,.08)" : "none",
                    backgroundColor: paga === "bonifico" ? T.accentSoft : T.card,
                    borderColor: paga === "bonifico" ? T.accent : T.border,
                    borderWidth: paga === "bonifico" ? "2px" : "1px",
                  }}
                >
                  <div className="flex items-center gap-3">
                    <CreditCard className="w-5 h-5" style={{ color: T.accent }} />
                    <div>
                      <div>Bonifico bancario</div>
                      <div className="text-xs mt-1" style={{ color: T.textMuted }}>Visualizza subito IBAN e causale</div>
                    </div>
                  </div>
                </button>
              )}

              {/* In salone */}
              {salone.metodiPagamento.inSalone && (
                <button
                  onClick={() => setPaga("salone")}
                  className="w-full p-5 border text-left transition"
                  style={{
                    borderRadius: 16,
                    boxShadow: tema === "chiaro" ? "0 2px 8px rgba(108,92,231,.08)" : "none",
                    backgroundColor: paga === "salone" ? T.accentSoft : T.card,
                    borderColor: paga === "salone" ? T.accent : T.border,
                    borderWidth: paga === "salone" ? "2px" : "1px",
                  }}
                >
                  <div className="flex items-center gap-3">
                    <Sparkles className="w-5 h-5" style={{ color: T.accent }} />
                    <div>
                      <div>{config.pagaInLoco}</div>
                      <div className="text-xs mt-1" style={{ color: T.textMuted }}>{config.pagaInLocoSub}</div>
                    </div>
                  </div>
                </button>
              )}
            </div>

            {/* Stripe Payment Element — si mostra dopo aver scelto carta */}
            {paga === "carta" && (
              <div className="mt-6 border overflow-hidden" style={{ borderColor: T.border, borderRadius: 16 }}>
                <div className="px-5 py-3 text-xs tracking-widest font-semibold" style={{ backgroundColor: "#635bff", color: "#fff", letterSpacing: "0.15em" }}>
                  INSERISCI I DATI DELLA CARTA
                </div>
                <div className="p-5" style={{ backgroundColor: T.card }}>
                  {stripeLoading && (
                    <div className="text-sm py-4 text-center" style={{ color: T.textMuted }}>Caricamento form pagamento...</div>
                  )}
                  {stripeError && (
                    <div className="text-sm py-2 px-3 rounded mb-3" style={{ backgroundColor: "#fef2f2", color: "#dc2626" }}>
                      ⚠ {stripeError}
                    </div>
                  )}
                  {/* Stripe monta il suo Payment Element in questo div */}
                  <div id="stripe-payment-element" />
                  {!stripeReady && !stripeLoading && !stripeError && (
                    <div className="text-xs mt-3" style={{ color: T.textMuted }}>Caricamento sicuro tramite Stripe...</div>
                  )}
                </div>
              </div>
            )}

            {/* Blocco bonifico — IBAN + causale visibili subito */}
            {paga === "bonifico" && codiceBonifico && (
              <div className="mt-4 border rounded-none overflow-hidden" style={{ borderColor: T.accent, borderRadius: 16 }}>
                {/* Header */}
                <div className="px-5 py-3 text-xs tracking-widest font-semibold" style={{ backgroundColor: T.accent, color: "#fff", letterSpacing: "0.15em" }}>
                  DATI PER IL BONIFICO
                </div>
                <div className="p-5 space-y-4" style={{ backgroundColor: T.card }}>

                  {/* Intestatario */}
                  <div>
                    <div className="text-xs tracking-widest mb-1" style={{ color: T.textMuted }}>INTESTATARIO</div>
                    <div className="text-sm font-semibold" style={{ color: T.text }}>{salone.metodiPagamento?.intestatario}</div>
                  </div>

                  {/* IBAN con copia */}
                  <div>
                    <div className="text-xs tracking-widest mb-1" style={{ color: T.textMuted }}>IBAN</div>
                    <div className="flex items-center justify-between gap-3">
                      <div className="font-mono text-sm font-semibold tracking-wider" style={{ color: T.text }}>{salone.metodiPagamento?.iban}</div>
                      <button
                        onClick={() => {
                          navigator.clipboard?.writeText(salone.metodiPagamento?.iban || "");
                          setIbanCopiato(true);
                          setTimeout(() => setIbanCopiato(false), 2000);
                        }}
                        className="text-xs px-3 py-1.5 flex-shrink-0 transition"
                        style={{ backgroundColor: ibanCopiato ? T.accent : T.accentSoft, color: ibanCopiato ? "#fff" : T.accent, border: `1px solid ${T.accent}`, borderRadius: 8 }}
                      >
                        {ibanCopiato ? "✓ Copiato" : "Copia"}
                      </button>
                    </div>
                  </div>

                  {/* Importo */}
                  {totale > 0 && (
                    <div>
                      <div className="text-xs tracking-widest mb-1" style={{ color: T.textMuted }}>IMPORTO</div>
                      <div className="text-sm font-semibold" style={{ color: T.text }}>€{totale}</div>
                    </div>
                  )}

                  {/* Causale — box evidenziato */}
                  <div className="p-4 border" style={{ backgroundColor: T.accentSoft, borderColor: T.borderStrong, borderRadius: 8 }}>
                    <div className="text-xs tracking-widest mb-2 font-semibold" style={{ color: T.accent, letterSpacing: "0.15em" }}>SCRIVI QUESTA CAUSALE</div>
                    <div className="font-mono text-base font-bold mb-3" style={{ color: T.text }}>{codiceBonifico}</div>
                    <button
                      onClick={() => {
                        navigator.clipboard?.writeText(codiceBonifico);
                        setCausaleCopiata(true);
                        setTimeout(() => setCausaleCopiata(false), 2000);
                      }}
                      className="w-full py-2.5 text-sm tracking-widest transition"
                      style={{ backgroundColor: causaleCopiata ? T.accent : T.dark, color: "#fff", letterSpacing: "0.15em", borderRadius: 8 }}
                    >
                      {causaleCopiata ? "✓ CAUSALE COPIATA" : "📋 COPIA CAUSALE"}
                    </button>
                  </div>

                  <p className="text-xs leading-relaxed" style={{ color: T.textMuted }}>
                    Usa questa causale esatta quando effettui il bonifico — il titolare la troverà nella sua banca e identificherà subito la tua prenotazione.
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* CONFERMA */}
        {step === 7 && (
          <div className="text-center py-8">
            <div className="inline-flex items-center justify-center w-20 h-20 rounded-full mb-6" style={{ backgroundColor: T.accentSoft, border: `2px solid ${T.accent}` }}>
              <Check className="w-10 h-10" style={{ color: T.accent }} />
            </div>
            <h2 className="text-3xl mb-3">Appuntamento confermato</h2>
            <p className="mb-8" style={{ color: T.textSoft }}>Ti abbiamo inviato una email di conferma. Riceverai un promemoria 24h prima dell'appuntamento.</p>

            <div className="border p-6 text-left max-w-sm mx-auto space-y-4" style={{ backgroundColor: T.card, borderColor: T.border, borderRadius: 16, boxShadow: tema === "chiaro" ? "0 2px 8px rgba(108,92,231,.08)" : "none" }}>
              <div className="flex items-start gap-3">
                <Scissors className="w-4 h-4 mt-1" style={{ color: T.textMuted }} />
                <div>
                  <div className="text-xs" style={{ color: T.textMuted }}>SERVIZI</div>
                  {serviziScelti.map(s => <div key={s.id}>{s.nome}</div>)}
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Calendar className="w-4 h-4 mt-1" style={{ color: T.textMuted }} />
                <div>
                  <div className="text-xs" style={{ color: T.textMuted }}>DATA E ORA</div>
                  <div>{data && fmtData(data).gs} {data?.getDate()} {data && fmtData(data).mese} · ore {ora}</div>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <User className="w-4 h-4 mt-1" style={{ color: T.textMuted }} />
                <div>
                  <div className="text-xs" style={{ color: T.textMuted }}>STYLIST</div>
                  <div>{staffScelto?.nome}</div>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <CreditCard className="w-4 h-4 mt-1" style={{ color: T.textMuted }} />
                <div>
                  <div className="text-xs" style={{ color: T.textMuted }}>PAGAMENTO</div>
                  <div>{paga === "salone" ? `€${totale} in salone` : `Pagato €${totale}`}</div>
                </div>
              </div>
            </div>

            <button onClick={reset} className="mt-8 text-sm tracking-widest transition" style={{ color: T.textSoft, letterSpacing: "0.2em" }}>
              NUOVA PRENOTAZIONE
            </button>
          </div>
        )}
      </main>

      {/* BOTTOM BAR */}
      {step >= 1 && step <= 6 && (
        <div className="fixed bottom-0 left-0 right-0 border-t" style={{ backgroundColor: T.card, borderColor: T.border }}>
          <div className="max-w-2xl mx-auto px-4 py-3 flex gap-2 justify-center">
            <button
              onClick={() => setStep(step - 1)}
              className="px-6 py-3 border text-sm transition flex items-center justify-center gap-2 whitespace-nowrap"
              style={{ borderColor: T.border, color: T.text, letterSpacing: "0.05em", borderRadius: 999 }}
            >
              <ArrowLeft className="w-4 h-4 flex-shrink-0" /> INDIETRO
            </button>
            <button
              onClick={() => step === 6 ? inviaPrenotazione() : setStep(step + 1)}
              disabled={!puoAvanzare || invioInCorso}
              className="px-8 py-3 text-sm transition flex items-center justify-center gap-2 disabled:opacity-30 whitespace-nowrap"
              style={{ backgroundColor: tema === "chiaro" ? "#6c5ce7" : T.dark, color: tema === "chiaro" ? "#fff" : T.bg, letterSpacing: "0.05em", borderRadius: 999 }}
            >
              {invioInCorso ? "INVIO..." : step === 6 ? "CONFERMA" : "AVANTI"} <ArrowRight className="w-4 h-4 flex-shrink-0" />
            </button>
          </div>
        </div>
      )}

      {/* TOAST "Link copiato" */}
      {linkCopiato && (
        <div style={{ position: "fixed", top: 24, left: "50%", transform: "translateX(-50%)", background: T.dark, color: T.bg, padding: "12px 20px", fontFamily: "'DM Sans', 'Helvetica Neue', sans-serif", fontSize: 14, zIndex: 10001, boxShadow: "0 4px 16px rgba(0,0,0,0.2)", display: "flex", alignItems: "center", gap: 8 }}>
          <Check size={16} /> Link copiato negli appunti
        </div>
      )}

      {/* MODAL CONDIVISIONE fallback */}
      {shareModalAperto && (
        <div onClick={() => setShareModalAperto(false)} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 10000, padding: 20 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 12, padding: "28px 24px", maxWidth: 460, width: "100%", fontFamily: "'DM Sans', 'Helvetica Neue', sans-serif", color: T.text }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
              <h3 style={{ fontSize: 20, fontWeight: 400, margin: 0 }}>Condividi {salone.nome}</h3>
              <button onClick={() => setShareModalAperto(false)} style={{ background: "transparent", border: "none", color: T.textSoft, cursor: "pointer", padding: 4, display: "flex" }}>
                <X size={20} />
              </button>
            </div>
            <p style={{ fontSize: 13, color: T.textSoft, margin: "0 0 16px", lineHeight: 1.5 }}>Copia il link qui sotto e incollalo dove vuoi:</p>
            <div style={{ padding: 14, background: T.bg, border: `1px solid ${T.border}`, fontSize: 13, fontFamily: "monospace", color: T.text, wordBreak: "break-all", marginBottom: 16 }}>
              {typeof window !== "undefined" ? window.location.href : "https://prenoty.com"}
            </div>
            <p style={{ fontSize: 11, color: T.textMuted, fontStyle: "italic", margin: "0 0 20px", lineHeight: 1.5 }}>
              💡 Tieni premuto sul testo qui sopra e tocca "Copia". Sui telefoni moderni l'icona condividi apre direttamente il menu nativo.
            </p>
            <button onClick={() => setShareModalAperto(false)} style={{ width: "100%", padding: 12, background: T.dark, color: T.bg, border: "none", fontFamily: "inherit", fontSize: 13, letterSpacing: "0.15em", cursor: "pointer" }}>CHIUDI</button>
          </div>
        </div>
      )}

      {/* MODAL "Aggiungi alla home" - istruzioni PWA con illustrazioni */}
      {pwaModalAperto && (
        <div
          onClick={() => setPwaModalAperto(false)}
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)", display: "flex", alignItems: "flex-end", justifyContent: "center", zIndex: 10000 }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ background: T.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: "24px 24px 40px", maxWidth: 500, width: "100%", color: T.text, maxHeight: "90vh", overflowY: "auto" }}
          >
            {/* Handle bar */}
            <div style={{ width: 36, height: 4, borderRadius: 2, background: T.border, margin: "0 auto 20px" }} />

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 20 }}>
              <div>
                <h3 style={{ fontSize: 20, fontWeight: 600, margin: "0 0 6px" }}>Aggiungi alla schermata Home</h3>
                <p style={{ fontSize: 13, color: T.textSoft, margin: 0, lineHeight: 1.5 }}>
                  Accedi a <strong style={{ color: T.text }}>{salone.nome}</strong> con un tocco, come un'app — senza passare dall'App Store.
                </p>
              </div>
              <button onClick={() => setPwaModalAperto(false)} style={{ background: "transparent", border: "none", color: T.textMuted, cursor: "pointer", padding: 4, flexShrink: 0, marginLeft: 12 }}>
                <X size={20} />
              </button>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {/* Step 1 */}
              <div style={{ background: T.bg, borderRadius: 16, padding: "16px 18px", display: "flex", gap: 14, alignItems: "center" }}>
                <div style={{ width: 32, height: 32, borderRadius: "50%", background: T.accent, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: 15, flexShrink: 0 }}>1</div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>Tocca il tasto <strong>Condividi</strong> del browser</div>
                  <div style={{ fontSize: 12, color: T.textMuted, lineHeight: 1.5 }}>Su iPhone: icona quadrato con freccia in basso alla pagina. Su Android: i 3 puntini in alto a destra.</div>
                </div>
                <div style={{ flexShrink: 0, width: 36, height: 36, border: `1.5px solid ${T.border}`, borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", color: T.accent }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>
                </div>
              </div>
              {/* Step 2 */}
              <div style={{ background: T.bg, borderRadius: 16, padding: "16px 18px", display: "flex", gap: 14, alignItems: "center" }}>
                <div style={{ width: 32, height: 32, borderRadius: "50%", background: T.accent, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: 15, flexShrink: 0 }}>2</div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>Tocca <strong>"Aggiungi alla schermata Home"</strong></div>
                  <div style={{ fontSize: 12, color: T.textMuted, lineHeight: 1.5 }}>Su alcuni dispositivi Android compare come "Installa app".</div>
                </div>
                <div style={{ flexShrink: 0, width: 36, height: 36, border: `1.5px solid ${T.border}`, borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", color: T.accent }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></svg>
                </div>
              </div>
              {/* Step 3 */}
              <div style={{ background: T.bg, borderRadius: 16, padding: "16px 18px", display: "flex", gap: 14, alignItems: "center" }}>
                <div style={{ width: 32, height: 32, borderRadius: "50%", background: T.accent, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: 15, flexShrink: 0 }}>3</div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>Tocca <strong>"Aggiungi"</strong> per confermare</div>
                  <div style={{ fontSize: 12, color: T.textMuted, lineHeight: 1.5 }}>L'icona del salone apparirà subito nella tua schermata Home.</div>
                </div>
                <div style={{ flexShrink: 0, width: 36, height: 36, border: `1.5px solid ${T.border}`, borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", color: T.accent }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="20 6 9 17 4 12"/></svg>
                </div>
              </div>
            </div>

            <button onClick={() => setPwaModalAperto(false)} style={{ width: "100%", marginTop: 20, padding: 15, background: T.accent, color: "#fff", border: "none", borderRadius: 12, fontFamily: "inherit", fontSize: 13, fontWeight: 600, letterSpacing: "0.1em", cursor: "pointer" }}>
              HO CAPITO
            </button>
          </div>
        </div>
      )}

      {/* Footer Prenoty (riconoscibile, niente di invadente) */}
      <footer className="text-center py-6 text-xs" style={{ color: T.textMuted, borderTop: `1px solid ${T.border}`, marginTop: 32 }}>
        Powered by <a href="https://prenoty.com" target="_blank" rel="noopener noreferrer" style={{ color: T.accent }}>Prenoty</a>
      </footer>

      {/* PULSANTE WHATSAPP — modalità pubblica (per i clienti finali del salone) */}
      {/* MODAL "Scrivi recensione" */}
      {modalRecensioneAperto && (
        <div
          onClick={() => !recensioneInviata && setModalRecensioneAperto(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.6)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 10000,
            padding: 20,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: T.card,
              border: `1px solid ${T.border}`,
              borderRadius: 12,
              padding: "32px 28px",
              maxWidth: 480,
              width: "100%",
              fontFamily: "'DM Sans', 'Helvetica Neue', sans-serif",
              color: T.text,
            }}
          >
            {recensioneInviata ? (
              <div style={{ textAlign: "center", padding: "20px 0" }}>
                <div style={{ width: 64, height: 64, borderRadius: "50%", background: T.accentSoft, display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 16px" }}>
                  <Check size={32} color={T.accent} />
                </div>
                <h3 style={{ fontSize: 20, fontWeight: 400, margin: "0 0 8px" }}>Grazie!</h3>
                <p style={{ fontSize: 14, color: T.textSoft, margin: 0 }}>La tua recensione è stata pubblicata.</p>
              </div>
            ) : (
              <>
                <h3 style={{ fontSize: 20, fontWeight: 400, margin: "0 0 6px" }}>Scrivi una recensione</h3>
                <p style={{ fontSize: 13, color: T.textSoft, margin: "0 0 20px" }}>
                  Racconta la tua esperienza presso {salone.nome}
                </p>

                <label style={{ fontSize: 11, color: T.textMuted, letterSpacing: "0.15em" }}>VALUTAZIONE</label>
                <div style={{ display: "flex", gap: 4, margin: "8px 0 20px" }}>
                  {[1, 2, 3, 4, 5].map(n => (
                    <button
                      key={n}
                      onClick={() => setNuovaRecensione({ ...nuovaRecensione, stelle: n })}
                      style={{ background: "transparent", border: "none", cursor: "pointer", padding: 4 }}
                    >
                      <Star size={32} style={{ fill: n <= nuovaRecensione.stelle ? T.accent : "transparent", color: T.accent }} />
                    </button>
                  ))}
                </div>

                <label style={{ fontSize: 11, color: T.textMuted, letterSpacing: "0.15em" }}>IL TUO NOME</label>
                <input
                  type="text"
                  value={nuovaRecensione.nome}
                  maxLength={60}
                  onChange={(e) => setNuovaRecensione({ ...nuovaRecensione, nome: e.target.value })}
                  placeholder="es. Marco R."
                  style={{ width: "100%", padding: "10px 12px", margin: "6px 0 16px", background: T.bg, border: `1px solid ${T.border}`, color: T.text, fontFamily: "inherit", fontSize: 14, outline: "none" }}
                />

                <label style={{ fontSize: 11, color: T.textMuted, letterSpacing: "0.15em" }}>LA TUA ESPERIENZA</label>
                <textarea
                  value={nuovaRecensione.testo}
                  maxLength={500}
                  onChange={(e) => setNuovaRecensione({ ...nuovaRecensione, testo: e.target.value })}
                  placeholder="Cosa ti è piaciuto? Cosa miglioreresti?"
                  rows={4}
                  style={{ width: "100%", padding: "10px 12px", margin: "6px 0 4px", background: T.bg, border: `1px solid ${T.border}`, color: T.text, fontFamily: "inherit", fontSize: 14, outline: "none", resize: "none" }}
                />
                <div style={{ fontSize: 11, color: T.textMuted, marginBottom: 20 }}>
                  {nuovaRecensione.testo.length} / 500 caratteri
                </div>
                {erroreRecensione && (
                  <div style={{ fontSize: 12, color: "#c0392b", marginBottom: 14 }}>{erroreRecensione}</div>
                )}

                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    onClick={() => setModalRecensioneAperto(false)}
                    style={{ flex: 1, padding: "12px", background: "transparent", border: `1px solid ${T.border}`, color: T.textSoft, fontFamily: "inherit", fontSize: 13, letterSpacing: "0.15em", cursor: "pointer" }}
                  >
                    ANNULLA
                  </button>
                  <button
                    onClick={inviaRecensione}
                    disabled={!nuovaRecensione.testo.trim() || !nuovaRecensione.nome.trim()}
                    style={{ flex: 1, padding: "12px", background: T.accent, border: "none", color: "#fff", fontFamily: "inherit", fontSize: 13, letterSpacing: "0.15em", cursor: (!nuovaRecensione.testo.trim() || !nuovaRecensione.nome.trim()) ? "not-allowed" : "pointer", opacity: (!nuovaRecensione.testo.trim() || !nuovaRecensione.nome.trim()) ? 0.4 : 1 }}
                  >
                    PUBBLICA
                  </button>
                </div>

                <p style={{ fontSize: 11, color: T.textMuted, marginTop: 16, fontStyle: "italic", lineHeight: 1.5 }}>
                  La tua recensione sarà pubblicata immediatamente e visibile a tutti.
                </p>
              </>
            )}
          </div>
        </div>
      )}

      {/* WhatsAppAssistenza spostata nella navbar */}
    </div>
    </>
  );
}
