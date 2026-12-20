import React from 'react';
import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Scissors, Calendar, Clock, User, Phone, CheckCircle, XCircle, CreditCard, Euro, TrendingUp, Bell, Search, MoreVertical, Settings, Users, Package, BarChart3, Home, Sun, Moon, Plus, Edit2, Trash2, Star, MessageSquare, LogOut, ChevronLeft, ChevronRight, ChevronUp, ChevronDown, FileText, Gift, Image, Camera, Globe, MapPin, X, Mail, Sparkles, Heart, Flower2, Music2, Zap, Waves, Link, Copy, Check, AlertTriangle, Download, Upload, Info } from "lucide-react";
import WhatsAppAssistenza from "./whatsapp-assistenza";
import { supabase } from "./supabase";

// =============================================================
// CONFIGURAZIONE PER TIPO DI ATTIVITÀ
// In base al tipo scelto dal professionista cambiano:
// - servizi predefiniti
// - etichette ("operatore" vs "estetista" vs "terapista")
// - icone
// - tagline
// =============================================================
const CONFIG_ATTIVITA = {
  parrucchiere: {
    nome: "Parrucchiere",
    icona: Scissors,
    operatoreSing: "Operatore",
    operatorePlur: "Operatori",
    spazio: "Postazione",
    serviziDefault: [
      { id: 1, nome: "Taglio Donna", durata: 45, prezzo: 35 },
      { id: 2, nome: "Taglio Uomo", durata: 30, prezzo: 20 },
      { id: 3, nome: "Colore", durata: 90, prezzo: 65 },
      { id: 4, nome: "Piega", durata: 30, prezzo: 25 },
      { id: 5, nome: "Taglio + Piega", durata: 60, prezzo: 50 },
      { id: 6, nome: "Colpi di Sole", durata: 120, prezzo: 85 },
    ],
  },
  estetista: {
    nome: "Estetista",
    icona: Sparkles,
    operatoreSing: "Estetista",
    operatorePlur: "Estetiste",
    spazio: "Cabina",
    serviziDefault: [
      { id: 1, nome: "Manicure", durata: 45, prezzo: 25 },
      { id: 2, nome: "Pedicure", durata: 60, prezzo: 35 },
      { id: 3, nome: "Pulizia viso", durata: 60, prezzo: 50 },
      { id: 4, nome: "Ceretta gambe", durata: 45, prezzo: 30 },
      { id: 5, nome: "Massaggio viso", durata: 50, prezzo: 45 },
      { id: 6, nome: "Trucco", durata: 60, prezzo: 55 },
    ],
  },
  spa: {
    nome: "SPA",
    icona: Flower2,
    operatoreSing: "Terapista",
    operatorePlur: "Terapisti",
    spazio: "Cabina",
    serviziDefault: [
      { id: 1, nome: "Massaggio rilassante", durata: 60, prezzo: 70 },
      { id: 2, nome: "Massaggio decontratturante", durata: 60, prezzo: 75 },
      { id: 3, nome: "Sauna + Bagno turco", durata: 90, prezzo: 40 },
      { id: 4, nome: "Trattamento corpo", durata: 75, prezzo: 90 },
      { id: 5, nome: "Day SPA completo", durata: 180, prezzo: 150 },
      { id: 6, nome: "Massaggio di coppia", durata: 60, prezzo: 130 },
    ],
  },
  generico: {
    nome: "Altro",
    icona: Calendar,
    operatoreSing: "Operatore",
    operatorePlur: "Operatori",
    spazio: "Sala",
    serviziDefault: [
      { id: 1, nome: "Servizio 30 minuti", durata: 30, prezzo: 30 },
      { id: 2, nome: "Servizio 60 minuti", durata: 60, prezzo: 50 },
      { id: 3, nome: "Servizio 90 minuti", durata: 90, prezzo: 70 },
    ],
  },
};


// Supabase restituisce max 1000 righe per richiesta: questa legge a pezzi finche' finiscono.
// "costruisci" deve restituire una query nuova ad ogni chiamata.
async function leggiTutteLeRighe(costruisci) {
  const PEZZO = 1000;
  let tutte = [];
  for (let da = 0; ; da += PEZZO) {
    const { data, error } = await costruisci().range(da, da + PEZZO - 1);
    if (error) return { data: null, error };
    tutte = tutte.concat(data || []);
    if (!data || data.length < PEZZO) break;
  }
  return { data: tutte, error: null };
}

// Normalizza numero di telefono: rimuove +39, 0039, spazi, trattini
// es. +393456789000 → 3456789000, 39 3456789000 → 3456789000
function normalizzaTel(tel) {
  if (!tel) return "";
  let n = tel.replace(/[\s\-().]/g, "");
  if (n.startsWith("+39")) n = n.slice(3);
  else if (n.startsWith("0039")) n = n.slice(4);
  else if (n.startsWith("39") && n.length > 10) n = n.slice(2);
  return n;
}

// Normalizza nome: minuscolo, spazi multipli ridotti, trim
// es. "  FRANCO  " → "franco", "marco bianchi" → "marco bianchi"
function normalizzaNome(nome) {
  if (!nome) return "";
  return nome.trim().toLowerCase().replace(/\s+/g, " ");
}

// Segreti del salone (chiave Stripe, password Report): tabella protetta, leggibile solo dal titolare.
// Compatibilità: se la tabella non c'è ancora nel database, si usano i vecchi campi di "saloni".
async function leggiSegreti(saloneId) {
  const { data, error } = await supabase.from("saloni_segreti").select("stripe_sk, report_password").eq("salone_id", saloneId).maybeSingle();
  return error ? null : (data || {});
}
async function salvaSegreti(saloneId, campi) {
  const { error } = await supabase.from("saloni_segreti").upsert({ salone_id: saloneId, ...campi, updated_at: new Date().toISOString() }, { onConflict: "salone_id" });
  return !error;
}

const SALVA_PILLOLA = {
  display: "block", width: "auto", margin: "12px auto 0", padding: "11px 28px", borderRadius: 8,
};

function SalvaBottone({ onClick, label = "SALVA", T }) {
  const [stato, setStato] = React.useState("idle");
  const handle = async () => {
    setStato("salvataggio");
    try {
      await onClick();
      setStato("ok");
    } catch {
      setStato("errore");
    }
    setTimeout(() => setStato("idle"), 2500);
  };
  const bg = stato === "ok" ? "#16a34a" : stato === "errore" ? "#dc2626" : T.accent;
  const testo = stato === "salvataggio" ? "SALVATAGGIO..." : stato === "ok" ? "✓ SALVATO" : stato === "errore" ? "ERRORE — RIPROVA" : label;
  return (
    <button
      onClick={handle}
      disabled={stato === "salvataggio"}
      className="text-sm tracking-widest"
      style={{ ...SALVA_PILLOLA, backgroundColor: bg, color: "#fff", border: "none", cursor: stato === "salvataggio" ? "wait" : "pointer", letterSpacing: "0.15em", transition: "background-color 0.3s" }}
    >
      {testo}
    </button>
  );
}

function CambioPassword({ T }) {
  const [vecchia, setVecchia] = React.useState("");
  const [nuova, setNuova] = React.useState("");
  const [conferma, setConferma] = React.useState("");
  const [msg, setMsg] = React.useState(null);
  const [loading, setLoading] = React.useState(false);

  const handleCambio = async () => {
    if (nuova !== conferma) { setMsg({ tipo: "errore", testo: "Le password non coincidono" }); return; }
    if (nuova.length < 8) { setMsg({ tipo: "errore", testo: "La password deve avere almeno 8 caratteri" }); return; }
    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: nuova });
      if (error) setMsg({ tipo: "errore", testo: error.message });
      else { setMsg({ tipo: "ok", testo: "Password aggiornata con successo!" }); setNuova(""); setConferma(""); }
    } catch(e) { setMsg({ tipo: "errore", testo: "Errore imprevisto" }); }
    setLoading(false);
  };

  return (
    <div className="space-y-3">
      <div>
        <label className="text-xs tracking-widest" style={{ color: T.textMuted }}>NUOVA PASSWORD</label>
        <input type="password" autoComplete="new-password" value={nuova} onChange={e => setNuova(e.target.value)} placeholder="Minimo 8 caratteri" className="w-full mt-1 p-3 border outline-none" style={{ backgroundColor: T.bg, borderColor: T.border, color: T.text }} />
      </div>
      <div>
        <label className="text-xs tracking-widest" style={{ color: T.textMuted }}>CONFERMA PASSWORD</label>
        <input type="password" autoComplete="new-password" value={conferma} onChange={e => setConferma(e.target.value)} placeholder="Ripeti la nuova password" className="w-full mt-1 p-3 border outline-none" style={{ backgroundColor: T.bg, borderColor: T.border, color: T.text }} />
      </div>
      {msg && <div className="text-sm p-3" style={{ background: msg.tipo === "ok" ? "rgba(93,226,121,0.1)" : "rgba(231,76,60,0.1)", color: msg.tipo === "ok" ? "#27ae60" : "#e74c3c", borderRadius: 8 }}>{msg.testo}</div>}
      <button onClick={handleCambio} disabled={loading} className="text-sm font-semibold" style={{ ...SALVA_PILLOLA, background: T.accent, color: "#fff", border: "none", cursor: "pointer" }}>
        {loading ? "Aggiornamento..." : "Aggiorna password"}
      </button>
    </div>
  );
}

export default function DashboardPrenoty() {
  const navigate = useNavigate();

  // TEMA
  const [tema, setTema] = useState(() => localStorage.getItem("prenoty-tema") || "chiaro"); // chiaro | scuro
  const T = tema === "chiaro" ? {
    bg: "#f4f3ff", card: "#ffffff", border: "#e0dcff", borderStrong: "#c4bdf8",
    text: "#1e1b3a", textSoft: "#4a4580", textMuted: "#9b96c8",
    accent: "#6c5ce7", accentSoft: "rgba(108,92,231,.12)",
    dark: "#1e1b3a", hover: "#f0edff", danger: "#c0392b", dangerSoft: "#fdecea",
  } : {
    bg: "#12102a", card: "#1c1a35", border: "#2e2a52", borderStrong: "#3f3a6e",
    text: "#f0eeff", textSoft: "#a29bfe", textMuted: "#6c6a9e",
    accent: "#a29bfe", accentSoft: "#2a2550",
    dark: "#f0eeff", hover: "#252248", danger: "#e74c3c", dangerSoft: "#3a1a1a",
  };

  const [sezione, setSezione] = useState("agenda"); // agenda, clienti, servizi, staff, report, impostazioni
  const [vista, setVista] = useState("oggi");
  const [saltaData, setSaltaData] = useState("");
  const [filtro, setFiltro] = useState("");

  const [refreshing, setRefreshing] = useState(false);
  const [filtroCard, setFiltroCard] = useState(null); // null | "pagati"

  // APPUNTAMENTO MANUALE
  const oggiISO = () => new Date().toISOString().split("T")[0];
  const [modalAppManuale, setModalAppManuale] = useState(false);
  const [salvandoApp, setSalvandoApp] = useState(false);
  const [erroreApp, setErroreApp] = useState("");
  const [nuovoApp, setNuovoApp] = useState({ nome: "", tel: "", email: "", serviziIds: [], data: oggiISO(), ora: "", staffId: "", note: "" });

  const apriModalApp = (cliente = null) => {
    setNuovoApp({
      nome: cliente?.nome || "",
      tel: cliente?.tel || "",
      email: cliente?.email || "",
      serviziIds: [],
      data: oggiISO(),
      ora: "",
      staffId: "",
      note: "",
    });
    setErroreApp("");
    if (cliente) setClienteDettaglio(null); // chiude la scheda cliente
    setModalAppManuale(true);
  };

  const toggleServizioApp = (id) => {
    setNuovoApp(prev => ({
      ...prev,
      serviziIds: prev.serviziIds.includes(id) ? prev.serviziIds.filter(x => x !== id) : [...prev.serviziIds, id],
      ora: "", // reset orario: cambia la durata totale
    }));
  };

  // Genera gli slot da 5 min dagli orari di lavoro del salone (supporta pausa, es. "08:00-12:00 15:00-20:00")
  const generaSlotApp = (dataStr) => {
    if (!dataStr || !salone.orari) return [];
    const chiavi = ["dom", "lun", "mar", "mer", "gio", "ven", "sab"];
    const giorno = new Date(dataStr + "T00:00:00").getDay();
    const speciale = (salone.apertureStraordinarie || []).find(a => a.giorno === dataStr);
    const orarioGiorno = speciale ? (speciale.orario || `${speciale.dalle}-${speciale.alle}`) : salone.orari[chiavi[giorno]];
    if (!orarioGiorno || orarioGiorno === "Chiuso") return [];
    const fasce = orarioGiorno.trim().split(" ");
    const slots = [];
    for (const fascia of fasce) {
      const [inizio, fine] = fascia.split("-");
      if (!inizio || !fine) continue;
      const [hI, mI] = inizio.split(":").map(Number);
      const [hF, mF] = fine.split(":").map(Number);
      if ([hI, mI, hF, mF].some(isNaN)) continue;
      let min = hI * 60 + mI;
      const fineMin = hF * 60 + mF;
      while (min < fineMin) {
        slots.push(`${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`);
        min += 5;
      }
    }
    return slots;
  };

  // Slot già occupati da prenotazioni esistenti in quella data (considera la durata)
  const slotOccupatiApp = (dataStr) => {
    const occ = new Set();
    const lista = generaSlotApp(dataStr);
    prenotazioni.filter(p => p.data === dataStr && p.stato !== "annullato").forEach(p => {
      const idx = lista.indexOf((p.ora || "").slice(0, 5));
      if (idx === -1) return;
      const nSlot = Math.ceil((p.durata || 30) / 30);
      for (let i = 0; i < nSlot; i++) if (idx + i < lista.length) occ.add(lista[idx + i]);
    });
    return occ;
  };

  // Slot mostrati nel menu: { ora, disponibile }
  const getSlotsApp = () => {
    const lista = generaSlotApp(nuovoApp.data);
    if (lista.length === 0) return [];
    if (!salone.bloccoSovrapposizione && !salone.bloccoOccupato) return lista.map((ora) => ({ ora, disponibile: true }));
    const tuttePrenotazioni = prenotazioni.filter(p => p.data === nuovoApp.data && p.stato !== "annullato");
    const staffId = nuovoApp.staffId ? Number(nuovoApp.staffId) : null;
    const prenPerOccupato = staffId ? tuttePrenotazioni.filter(p => p.staff_id === staffId) : tuttePrenotazioni;
    const prenPerSovrap = staffId ? tuttePrenotazioni.filter(p => p.staff_id === staffId || p.staff_id === null) : tuttePrenotazioni;
    return lista.map((ora) => {
      const [h, m] = ora.split(":").map(Number);
      const slotMin = h * 60 + m;
      const contaPresenti = (lista, conPausa) => {
        let n = 0;
        for (const p of lista) {
          const [ph, pm] = (p.ora || "00:00").slice(0, 5).split(":").map(Number);
          const startMin = ph * 60 + pm;
          const endMin = startMin + (p.durata || 30) + (conPausa ? (p.pausa || 0) : 0);
          if (startMin <= slotMin && slotMin < endMin) n++;
        }
        return n;
      };
      // Stesse regole della pagina pubblica: "blocco occupati" conta anche la pausa tra un cliente e l'altro
      if (salone.bloccoOccupato && contaPresenti(prenPerOccupato, true) >= 1) return { ora, disponibile: false };
      if (salone.bloccoSovrapposizione && contaPresenti(prenPerSovrap, false) >= (salone.limiteSovrapposizione ?? 3)) return { ora, disponibile: false };
      return { ora, disponibile: true };
    });
  };

  const salvaAppManuale = async () => {
    if (!nuovoApp.nome.trim() || !nuovoApp.tel.trim() || nuovoApp.serviziIds.length === 0 || !nuovoApp.data || !nuovoApp.ora) {
      setErroreApp("Compila nome, telefono, almeno un servizio, data e ora.");
      return;
    }
    setSalvandoApp(true);
    setErroreApp("");
    try {
      const serviziSel = servizi.filter(s => nuovoApp.serviziIds.includes(s.id));
      const durataTot = serviziSel.reduce((a, s) => a + (s.durata || 0), 0) || 30;
      const pausaTot = serviziSel.reduce((a, s) => a + (s.pausa || 0), 0);
      const prezzoTot = serviziSel.reduce((a, s) => a + (s.prezzo || 0), 0);
      const nomiServizi = serviziSel.map(s => s.nome).join(", ");
      const { data: ins, error } = await supabase.from("prenotazioni").insert({
        salone_id: salone.dbId,
        servizio_id: serviziSel[0]?.id || null,
        staff_id: nuovoApp.staffId ? Number(nuovoApp.staffId) : null,
        nome_cliente: nuovoApp.nome.trim(),
        telefono_cliente: normalizzaTel(nuovoApp.tel) || null,
        email_cliente: nuovoApp.email.trim() || null,
        data: nuovoApp.data,
        ora: nuovoApp.ora,
        stato: "confermato",
        durata_totale: durataTot,
        pausa_totale: pausaTot,
        nomi_servizi: nomiServizi,
        prezzo: prezzoTot,
        note: nuovoApp.note.trim() || null,
        metodo_pagamento: "salone",
      }).select().single();

      if (error) { setErroreApp(`Errore: ${error.message}`); return; }

      // Se ha il telefono, crea/aggiorna il cliente in anagrafica
      if (salone.dbId) {
        const telNorm = normalizzaTel(nuovoApp.tel);
        const nomeNorm = normalizzaNome(nuovoApp.nome);

        // 1. Cerca per telefono (match più affidabile)
        let esistente = null;
        if (telNorm) {
          const { data } = await supabase.from("clienti")
            .select("id").eq("salone_id", salone.dbId).eq("telefono", telNorm).maybeSingle();
          esistente = data;
        }

        // 2. Se non trovato per tel, cerca per nome normalizzato
        if (!esistente && nomeNorm) {
          const { data: tuttiClienti } = await supabase.from("clienti")
            .select("id, nome").eq("salone_id", salone.dbId);
          esistente = (tuttiClienti || []).find(c => normalizzaNome(c.nome) === nomeNorm) || null;
        }

        if (!esistente) {
          await supabase.from("clienti").insert({
            salone_id: salone.dbId,
            nome: nuovoApp.nome.trim(),
            telefono: telNorm || null,
            email: nuovoApp.email.trim() || null,
          });
          caricaClienti(salone.dbId);
        }
      }

      // Se è stata inserita l'email, invia conferma al cliente E notifica al titolare
      if (nuovoApp.email.trim()) {
        const staffNome = staff.find(s => s.id === Number(nuovoApp.staffId))?.nome || null;
        try {
          const res = await fetch("/api/send-booking-email", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              salone_id: salone.dbId,
              emailCliente: nuovoApp.email.trim(),
              emailTitolare: salone.email || null,
              nomeCliente: nuovoApp.nome.trim(),
              telefonoCliente: nuovoApp.tel.trim(),
              nomeSalone: salone.nome,
              servizi: nomiServizi,
              data: nuovoApp.data,
              ora: nuovoApp.ora,
              staff: staffNome,
              prezzo: prezzoTot,
              slugSalone: salone.slug || null,
              metodoPagamento: "salone",
            }),
          });
          if (!res.ok) {
            const txt = await res.text();
            setErroreApp(`Appuntamento salvato ✓ ma email non inviata: ${txt}`);
            setSalvandoApp(false);
            return; // tieni aperto per mostrare il motivo
          }
        } catch (e) {
          setErroreApp(`Appuntamento salvato ✓ ma email non inviata: ${e.message}`);
          setSalvandoApp(false);
          return;
        }
      }

      setModalAppManuale(false);
    } catch (err) {
      setErroreApp(`Errore: ${err.message}`);
    } finally {
      setSalvandoApp(false);
    }
  };
  const [reportLocked, setReportLocked] = useState(true);
  const [reportPwdInput, setReportPwdInput] = useState("");
  const [reportPwdError, setReportPwdError] = useState(false);
  const [pwdImpostazMode, setPwdImpostazMode] = useState(""); // "" | "set" | "change" | "disable" | "recover"
  const [pwdImpostazInput, setPwdImpostazInput] = useState("");
  const [pwdImpostazConfirm, setPwdImpostazConfirm] = useState("");
  const [pwdImpostazConfirm2, setPwdImpostazConfirm2] = useState("");
  const [dettaglio, setDettaglio] = useState(null);
  const [detEditMode, setDetEditMode] = useState(false);
  const [detEditServizi, setDetEditServizi] = useState([]);
  const [detEditPrezzoExtra, setDetEditPrezzoExtra] = useState(0);
  const [detEditDescExtra, setDetEditDescExtra] = useState("");
  const [detEditNote, setDetEditNote] = useState("");
  const [detEditSaving, setDetEditSaving] = useState(false);
  const [menuAperto, setMenuAperto] = useState(false);

  // TIPO DI ATTIVITÀ (parrucchiere | estetista | spa)
  // Determina servizi predefiniti, etichette, icona, in tutta l'app.
  // In produzione viene salvato in Supabase al primo accesso.
  const [tipoAttivita, setTipoAttivita] = useState("parrucchiere");
  const config = CONFIG_ATTIVITA[tipoAttivita];
  const IconaAttivita = config.icona;

  // Persisti tema in localStorage
  useEffect(() => { localStorage.setItem("prenoty-tema", tema); }, [tema]);

  // Aggiornamento manuale dei dati (icona ↻ nell'header)
  const aggiornaDati = () => {
    setRefreshing(true);
    window.location.reload();
  };

useEffect(() => {
    const caricaDati = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      const userId = session.user.id;
      setUserId(userId);

      // Carica dati salone
      const { data: saloneDb, error: errSalone } = await supabase
        .from("saloni")
        .select("*")
        .eq("user_id", userId)
        .maybeSingle();
      // Se la lettura e' fallita non si crea un salone nuovo (creerebbe un doppione vuoto)
      if (errSalone) return;

      // Segreti dalla tabella protetta (se esiste), altrimenti dai vecchi campi
      let segreti = null;
      if (saloneDb) segreti = await leggiSegreti(saloneDb.id);
      const reportPasswordDb = segreti?.report_password || saloneDb?.report_password || "";
      const stripeSkDb = segreti?.stripe_sk || saloneDb?.metodi_pagamento?.stripe_sk || "";

      if (saloneDb) {
        setSalone(prev => ({
          ...prev,
          nome: saloneDb.nome || prev.nome,
          indirizzo: saloneDb.indirizzo || prev.indirizzo,
          telefono: saloneDb.telefono || prev.telefono,
          email: saloneDb.email || prev.email,
          slug: saloneDb.slug || prev.slug,
          dbId: saloneDb.id,
          orari: saloneDb.orari || prev.orari,
          descrizione: saloneDb.descrizione || prev.descrizione,
          logo: saloneDb.logo || prev.logo,
          copertina: saloneDb.copertina || null,
          copertina_y: saloneDb.copertina_y ?? 50,
          galleria: saloneDb.galleria || [],
          social: saloneDb.social || prev.social,
          mostraRecensioni: saloneDb.mostra_recensioni ?? true,
          mostraMappa: saloneDb.mostra_mappa ?? true,
          mostraOrari: saloneDb.mostra_orari ?? true,
          mostraGalleria: saloneDb.mostra_galleria ?? true,
          mostraSocial: saloneDb.mostra_social ?? true,
          mostraStatistiche: saloneDb.mostra_statistiche ?? true,
          reportPassword: reportPasswordDb,
          statoAbbonamento: saloneDb.stato_abbonamento || "",
          bloccoSovrapposizione: saloneDb.blocco_sovrapposizione ?? false,
          limiteSovrapposizione: saloneDb.limite_sovrapposizione ?? 3,
          bloccoOccupato: saloneDb.blocco_occupato ?? false,
          bloccoOrarioChiusura: saloneDb.blocco_orario_chiusura ?? false,
          prenotazioneAnticipo: saloneDb.prenotazione_anticipo || "1mese",
          ferieAttive: saloneDb.ferie_attive ?? false,
          ferieDal: saloneDb.ferie_dal || "",
          ferieAl: saloneDb.ferie_al || "",
          ferieMessaggio: saloneDb.ferie_messaggio || "",
          chiusureTemporanee: saloneDb.chiusure_temporanee || [],
          apertureStraordinarie: saloneDb.aperture_straordinarie || [],
          suonoNotifica: saloneDb.suono_notifica || "ding",
          abbonamentoAttivo: saloneDb.abbonamento_attivo ?? false,
          abbonamentoScade: saloneDb.abbonamento_scade_il || null,
          provaScadeIl: saloneDb.prova_scade_il || null,
          pianoSpeciale: saloneDb.piano_speciale || null,
        }));
        if (saloneDb.metodi_pagamento) {
          setMetodiPagamento(prev => ({
            ...prev,
            ...saloneDb.metodi_pagamento,
            bonifico: saloneDb.metodi_pagamento.bonifico ?? false,
            iban: saloneDb.metodi_pagamento.iban || "",
            intestatario: saloneDb.metodi_pagamento.intestatario || "",
            inSalone: saloneDb.metodi_pagamento.inSalone ?? true,
            stripe: saloneDb.metodi_pagamento.stripe ?? false,
            stripe_pk: saloneDb.metodi_pagamento.stripe_pk || "",
            stripe_sk: stripeSkDb,
          }));
        }
        if (saloneDb.tipo && CONFIG_ATTIVITA[saloneDb.tipo]) {
          setTipoAttivita(saloneDb.tipo);
        }
        if (saloneDb.staff && saloneDb.staff.length > 0) {
          setStaff(saloneDb.staff);
        }
        if (Array.isArray(saloneDb.recensioni) && saloneDb.recensioni.length > 0) {
          setRecensioni(saloneDb.recensioni);
        }
      }

      // ── Auto-crea record saloni se mancante (primo accesso dopo conferma email) ──
      // Il record non esiste perché alla registrazione l'utente non aveva ancora
      // confermato la mail, quindi l'insert era bloccato da RLS.
      // I dati di tipo/nome vengono letti dai metadati utente salvati al signup.
      if (!saloneDb) {
        const { data: { user } } = await supabase.auth.getUser();
        const meta   = user?.user_metadata || {};
        const tipo   = meta.tipo_attivita || "parrucchiere";
        const nome   = meta.nome_salone   || "Il mio salone";
        const slug   = "salone-" + userId.slice(0, 8);
        // Prova gratuita: 14 giorni dalla creazione del salone
        const provaScade = new Date();
        provaScade.setDate(provaScade.getDate() + 14);
        const { data: nuovoSalone, error: errIns } = await supabase
          .from("saloni")
          .insert({ user_id: userId, nome, slug, email: user.email, tipo, prova_scade_il: provaScade.toISOString().split("T")[0] })
          .select()
          .single();
        if (!errIns && nuovoSalone) {
          setSalone(prev => ({ ...prev, nome, slug, email: user.email, dbId: nuovoSalone.id }));
          setTipoAttivita(tipo);
          // Ricarica i dati ora che il record esiste
          caricaDati();
          return;
        }
      }

      if (!saloneDb?.id) return;

      // Carica servizi da Supabase usando salone_id (ordinati per posizione)
      const { data: serviziDb } = await supabase
        .from("servizi")
        .select("*")
        .eq("salone_id", saloneDb.id)
        .order("posizione", { ascending: true });

      setServizi(serviziDb && serviziDb.length > 0 ? serviziDb.map(s => ({
        id: s.id,
        nome: s.nome,
        durata: s.durata,
        prezzo: s.prezzo,
        pausa: s.pausa || 0,
        nota: s.nota || "",
        posizione: s.posizione ?? 0,
      })) : []);

      // Carica prenotazioni reali da Supabase
      if (saloneDb) {
        const { data: prenDb } = await leggiTutteLeRighe(() => supabase
          .from("prenotazioni")
          .select("*")
          .eq("salone_id", saloneDb.id)
          .order("created_at", { ascending: false })
          .order("id"));

        // Notifiche lette: da Supabase (cross-device) + localStorage (fallback offline)
        const letteDb = Array.isArray(saloneDb.notifiche_lette) ? saloneDb.notifiche_lette : [];
        const letteStorage = JSON.parse(localStorage.getItem("prenoty_notifiche_lette") || "[]");
        const letteSet = new Set([...letteDb, ...letteStorage]);

        setPrenotazioni(prenDb ? prenDb.map(p => ({
          id: p.id,
          cliente: p.nome_cliente,
          tel: p.telefono_cliente,
          email: p.email_cliente || "",
          servizio: p.nomi_servizi || serviziDb?.find(s => s.id === p.servizio_id)?.nome || "Servizio",
          durata: p.durata_totale || serviziDb?.find(s => s.id === p.servizio_id)?.durata || 30,
          prezzo: p.prezzo || serviziDb?.find(s => s.id === p.servizio_id)?.prezzo || 0,
          data: p.data,
          ora: p.ora?.slice(0, 5) || "",
          stato: p.stato || "confermato",
          pagamento: "salone",
          metodoPagamento: p.metodo_pagamento || "salone",
          bonificoConfermato: p.bonifico_confermato ?? false,
          codiceBonifico: p.codice_bonifico || null,
          staffId: p.staff_id || 1,
          staff_id: p.staff_id ?? null,
          pausa: p.pausa_totale || 0,
          nuovo: !letteSet.has(p.id),
          note: p.note || "",
          extraDescrizione: p.extra_descrizione || "",
          extraImporto: p.extra_importo || 0,
          creatoIl: p.created_at || null,
        })) : []);
        if (saloneDb) caricaClienti(saloneDb.id);
      }
    };
    caricaDati();
  }, []);

  const [suggerimentiIndirizzo, setSuggerimentiIndirizzo] = useState([]);

  // DATI SALONE (modificabili in impostazioni → così l'app serve per qualsiasi attività beauty)
  const [salone, setSalone] = useState({
    nome: "Atelier Bellezza",
    indirizzo: "",
    telefono: "",
    email: "info@atelierbellezza.it",
    logo: null, // URL dell'immagine del logo caricato dal parrucchiere
    copertina: null, // URL foto di copertina (banner in cima alla pagina cliente)
    copertina_y: 50, // Posizione verticale copertina (0=top, 50=center, 100=bottom)
    orari: { lun: "09:00-19:00", mar: "09:00-19:00", mer: "09:00-19:00", gio: "09:00-19:00", ven: "09:00-19:00", sab: "09:00-18:00", dom: "Chiuso" },

    // VETRINA — contenuti che il cliente vede sulla home pubblica
    descrizione: "Salone storico nel cuore di Milano. Specializzati in colore, taglio e cura della persona. Ti aspettiamo con un caffè.",
    galleria: [], // max 6 foto del salone/lavori (data URL)
    social: { instagram: "", facebook: "", tiktok: "", sito: "" },

    // INTERRUTTORI vetrina (il parrucchiere decide cosa mostrare al cliente)
    mostraRecensioni: true,
    mostraMappa: true,
    mostraOrari: true,
    mostraGalleria: true,
    mostraSocial: true,
    mostraStatistiche: true,
    bloccoSovrapposizione: false,
    limiteSovrapposizione: 3,
    bloccoOccupato: false,
    bloccoOrarioChiusura: false,
    prenotazioneAnticipo: "1mese",
    ferieAttive: false,
    ferieDal: "",
    ferieAl: "",
    ferieMessaggio: "",
    chiusureTemporanee: [],
    apertureStraordinarie: [],
    suonoNotifica: "ding",
    reportPassword: "",
    statoAbbonamento: "",
    abbonamentoAttivo: false,
    abbonamentoScade: null,
    provaScadeIl: null,
  });

  // RECENSIONI (in produzione arriveranno da Supabase, qui mock per la demo)
  // RECENSIONI
  // - stelle 1-5
  // - testo: messaggio del cliente
  // - rispostaProprietario: testo (null se non ancora risposto)
  // - segnalata: boolean (proprietario può segnalare a admin Prenoty)
  // - nascosta: boolean (admin può nasconderla dopo segnalazione)
  const [recensioni, setRecensioni] = useState([]);

  // State per gestione risposte/segnalazioni
  const [risposteInCorso, setRisposteInCorso] = useState({}); // { recensioneId: "testo bozza" }

  const salvaRecensioni = async (nuovaLista) => {
    setRecensioni(nuovaLista);
    if (salone.dbId) {
      await supabase.from("saloni").update({ recensioni: nuovaLista }).eq("id", salone.dbId);
    }
  };

  const inviaRisposta = (recId) => {
    const testo = risposteInCorso[recId]?.trim();
    if (!testo) return;
    const nuovaLista = recensioni.map(r => r.id === recId ? { ...r, rispostaProprietario: testo } : r);
    salvaRecensioni(nuovaLista);
    setRisposteInCorso({ ...risposteInCorso, [recId]: "" });
  };

  const eliminaRisposta = (recId) => {
    const nuovaLista = recensioni.map(r => r.id === recId ? { ...r, rispostaProprietario: null } : r);
    salvaRecensioni(nuovaLista);
  };

  const segnalaRecensione = (recId) => {
    const oggi = new Date().toLocaleDateString("it-IT", { day: "2-digit", month: "long", year: "numeric" });
    const nuovaLista = recensioni.map(r =>
      r.id === recId
        ? { ...r, segnalata: !r.segnalata, segnalataIl: !r.segnalata ? oggi : null }
        : r
    );
    salvaRecensioni(nuovaLista);
  };
  const mediaStelle = recensioni.length > 0
    ? (recensioni.reduce((s, r) => s + r.stelle, 0) / recensioni.length).toFixed(1)
    : 0;

  // METODI DI PAGAMENTO (il parrucchiere sceglie quali attivare)
  const [metodiPagamento, setMetodiPagamento] = useState({
    bonifico: false,       // Bonifico bancario (con IBAN)
    iban: "",              // IBAN del salone per il bonifico
    intestatario: "",      // Intestatario del conto
    inSalone: true,        // Paga direttamente in salone
    stripe: false,         // Pagamenti online con carta via Stripe
    stripe_pk: "",         // Chiave pubblica Stripe (pk_live_... o pk_test_...)
    stripe_sk: "",         // Chiave segreta Stripe (sk_live_... o sk_test_...)
  });

  // STAFF - ora con foto e max 5 operatori
  const [staff, setStaff] = useState([
    { id: 1, nome: "Titolare", ruolo: "Titolare", colore: "#6c5ce7", foto: null },
  ]);
  const MAX_STAFF = 15;

  // Modifica inline staff: { id: 2, campo: "nome" | "ruolo" }
  const [modificaStaff, setModificaStaff] = useState(null);

  const aggiornaStaff = async (id, campo, valore) => {
    const nuovoStaff = staff.map(s => s.id === id ? { ...s, [campo]: valore } : s);
    setStaff(nuovoStaff);
    if (salone.dbId) {
      await supabase.from("saloni").update({ staff: nuovoStaff }).eq("id", salone.dbId);
    }
  };

  // Modal eliminazione staff (in-app, funziona ovunque)
  const [confermaEliminaStaff, setConfermaEliminaStaff] = useState(null);

  const eliminaStaff = (id) => {
    if (staff.length <= 1) {
      alert("Non puoi eliminare l'ultimo operatore. Il salone deve avere almeno 1 persona.");
      return;
    }
    setConfermaEliminaStaff(id);
  };

  const eseguiEliminaStaff = async () => {
    if (!confermaEliminaStaff) return;
    const nuovoStaff = staff.filter(s => s.id !== confermaEliminaStaff);
    setStaff(nuovoStaff);
    if (salone.dbId) {
      await supabase.from("saloni").update({ staff: nuovoStaff }).eq("id", salone.dbId);
    }
    setConfermaEliminaStaff(null);
  };

  const nuovoStaff = async () => {
    if (staff.length >= MAX_STAFF) return;
    const nuovoId = Math.max(0, ...staff.map(s => s.id)) + 1;
    const coloriDisponibili = ["#6c5ce7", "#a29bfe", "#fd79a8", "#00cec9", "#fdcb6e"];
    const colore = coloriDisponibili[staff.length % coloriDisponibili.length];
    const nuovoMembro = { id: nuovoId, nome: "Nuovo operatore", ruolo: config.operatoreSing, colore, foto: null };
    const nuovoStaffList = [...staff, nuovoMembro];
    setStaff(nuovoStaffList);
    setModificaStaff({ id: nuovoId, campo: "nome" });
    if (salone.dbId) {
      await supabase.from("saloni").update({ staff: nuovoStaffList }).eq("id", salone.dbId);
    }
  };

  // Gestisce upload foto (logo salone o foto staff)
  const uploadFoto = (file, callback, maxSize = 1200) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new window.Image();
      img.onload = () => {
        let w = img.width;
        let h = img.height;
        if (w > maxSize || h > maxSize) {
          if (w > h) { h = Math.round(h * maxSize / w); w = maxSize; }
          else { w = Math.round(w * maxSize / h); h = maxSize; }
        }
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        canvas.getContext("2d").drawImage(img, 0, 0, w, h);
        callback(canvas.toDataURL("image/jpeg", 0.80));
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  };

  // USER ID (salvato per usarlo nelle operazioni Supabase sui servizi)
  const [userId, setUserId] = useState(null);
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) setUserId(session.user.id);
    });
  }, []);

  // SALVATAGGIO IMPOSTAZIONI SALONE
  const [salvataggioStato, setSalvataggioStato] = useState(null);
  const [salvataggioVetrinaStato, setSalvataggioVetrinaStato] = useState(null);
  const [linkCopiato, setLinkCopiato] = useState(false);
  const salvaSalone = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;
    const uid = session.user.id;
    setUserId(uid);
    setSalvataggioStato("salvataggio");

    const provaScadeIl = new Date();
    provaScadeIl.setDate(provaScadeIl.getDate() + 14);

    const payload = {
      user_id: uid,
      nome: salone.nome,
      slug: salone.slug || salone.nome.toLowerCase().trim().replace(/[^a-z0-9\s-]/g, "").replace(/\s+/g, "-"),
      indirizzo: salone.indirizzo,
      telefono: salone.telefono,
      email: salone.email,
      tipo: tipoAttivita,
      logo: salone.logo,
      prova_scade_il: salone.dbId ? undefined : provaScadeIl.toISOString().split("T")[0],
    };

    let error;
    if (salone.dbId) {
      const res = await supabase.from("saloni").update(payload).eq("id", salone.dbId);
      error = res.error;
    } else {
      const res = await supabase.from("saloni").insert(payload).select().single();
      error = res.error;
      if (res.data) setSalone(prev => ({ ...prev, dbId: res.data.id }));
    }

    setSalvataggioStato(error ? "errore" : "ok");
    setTimeout(() => setSalvataggioStato(null), 3000);
  };

  // SERVIZI — caricati da Supabase (vedi useEffect sopra), fallback ai default
  const [servizi, setServizi] = useState([]);

  // Modifica inline servizi: tiene traccia di quale servizio si sta modificando
  const [modificaServizio, setModificaServizio] = useState(null);

  // Menu tre puntini servizi
  const [menuServizio, setMenuServizio] = useState(null);

  // Modal di conferma per cambio tipo attività
  const [confermaCambioTipo, setConfermaCambioTipo] = useState(null);

  const cambiaTipoAttivita = (nuovoTipo) => {
    if (nuovoTipo === tipoAttivita) return;
    setConfermaCambioTipo(nuovoTipo);
  };

  const eseguiCambioTipo = async () => {
    if (!confermaCambioTipo) return;
    setTipoAttivita(confermaCambioTipo);
    setServizi([]);
    setConfermaCambioTipo(null);
    if (!userId) return;
    await supabase.from("saloni").update({ tipo: confermaCambioTipo }).eq("user_id", userId);
    await supabase.from("servizi").delete().eq("salone_id", salone.dbId);
  };

  const aggiornaServizio = async (id, campo, valore) => {
    const valoreFinale = (campo === "nome" || campo === "nota") ? valore : Number(valore) || 0;
    setServizi(servizi.map(s => s.id === id ? { ...s, [campo]: valoreFinale } : s));
    if (!salone.dbId) return;
    await supabase.from("servizi").update({ [campo]: valoreFinale }).eq("id", id).eq("salone_id", salone.dbId);
  };

  // Modal eliminazione servizio
  const [confermaEliminaServizio, setConfermaEliminaServizio] = useState(null);
  const [assistenzaAperta, setAssistenzaAperta] = useState(false);

  const eliminaServizio = (id) => {
    setConfermaEliminaServizio(id);
  };

  const eseguiEliminaServizio = async () => {
    if (!confermaEliminaServizio) return;
    const idDaEliminare = confermaEliminaServizio;
    setConfermaEliminaServizio(null);
    // Aggiorna stato locale ottimisticamente
    setServizi(prev => prev.filter(s => s.id !== idDaEliminare));
    // 1. Azzera servizio_id nelle prenotazioni esistenti (evita blocco FK)
    await supabase.from("prenotazioni").update({ servizio_id: null }).eq("servizio_id", idDaEliminare);
    // 2. Elimina il servizio
    await supabase.from("servizi").delete().eq("id", idDaEliminare);
    // 3. Ricarica dal DB per confermare
    if (salone.dbId) {
      const { data } = await supabase.from("servizi").select("*").eq("salone_id", salone.dbId).order("posizione", { ascending: true });
      if (data) setServizi(data.map(s => ({ id: s.id, nome: s.nome, durata: s.durata, prezzo: s.prezzo, pausa: s.pausa || 0, nota: s.nota || "", posizione: s.posizione ?? 0 })));
    }
  };

  const nuovoServizio = async () => {
    const nuovaPosizione = servizi.length;
    const servizioTemp = { nome: "Nuovo servizio", durata: 30, prezzo: 0, nota: "", posizione: nuovaPosizione };
    if (salone.dbId) {
      const { data } = await supabase.from("servizi")
        .insert({ nome: servizioTemp.nome, durata: servizioTemp.durata, prezzo: servizioTemp.prezzo, salone_id: salone.dbId, posizione: nuovaPosizione })
        .select()
        .single();
      if (data) {
        setServizi(prev => [...prev, { id: data.id, nome: data.nome, durata: data.durata, prezzo: data.prezzo, pausa: data.pausa || 0, nota: data.nota || "", posizione: nuovaPosizione }]);
        setModificaServizio({ id: data.id, campo: "nome" });
        return;
      }
    }
    // Fallback offline
    const nuovoId = Math.max(0, ...servizi.map(s => s.id)) + 1;
    setServizi(prev => [...prev, { id: nuovoId, ...servizioTemp }]);
    setModificaServizio({ id: nuovoId, campo: "nome" });
  };

  const spostaPosizione = async (id, direzione) => {
    const idx = servizi.findIndex(s => s.id === id);
    if (direzione === "su" && idx === 0) return;
    if (direzione === "giu" && idx === servizi.length - 1) return;
    const swapIdx = direzione === "su" ? idx - 1 : idx + 1;
    const nuovi = [...servizi];
    [nuovi[idx], nuovi[swapIdx]] = [nuovi[swapIdx], nuovi[idx]];
    setServizi(nuovi);
    if (salone.dbId) {
      await Promise.all([
        supabase.from("servizi").update({ posizione: swapIdx }).eq("id", nuovi[swapIdx].id).eq("salone_id", salone.dbId),
        supabase.from("servizi").update({ posizione: idx }).eq("id", nuovi[idx].id).eq("salone_id", salone.dbId),
      ]);
    }
  };

  // CLIENTI
  const [clienti, setClienti] = useState([]);
  const [clienteDettaglio, setClienteDettaglio] = useState(null); // cliente aperto nel pannello
  const [editNote, setEditNote] = useState("");
  const [editNascita, setEditNascita] = useState("");
  const [editTel, setEditTel] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [cercaCliente, setCercaCliente] = useState("");
  const [ordinaClienti, setOrdinaClienti] = useState("az");
  const [salvandoCliente, setSalvandoCliente] = useState(false);
  const [salvatoOk, setSalvatoOk] = useState(false);
  const [erroreCliente, setErroreCliente] = useState("");

  // Compleanno: oggi o entro 7 giorni
  const infoCompleanno = (dataNascita) => {
    if (!dataNascita) return null;
    const oggi = new Date();
    const nascita = new Date(dataNascita + "T00:00:00");
    const comp = new Date(oggi.getFullYear(), nascita.getMonth(), nascita.getDate());
    const diff = Math.ceil((comp - oggi) / (1000 * 60 * 60 * 24));
    if (diff === 0) return "oggi";
    if (diff > 0 && diff <= 7) return `tra ${diff} giorn${diff === 1 ? "o" : "i"}`;
    // Controlla anche anno prossimo se è già passato
    const compProssimo = new Date(oggi.getFullYear() + 1, nascita.getMonth(), nascita.getDate());
    const diffP = Math.ceil((compProssimo - oggi) / (1000 * 60 * 60 * 24));
    if (diffP <= 7) return `tra ${diffP} giorn${diffP === 1 ? "o" : "i"}`;
    return null;
  };

  const caricaClienti = async (saloneId) => {
    const oggi = new Date().toISOString().split("T")[0]; // YYYY-MM-DD

    const [{ data: clientiDb }, { data: prenDb }] = await Promise.all([
      supabase.from("clienti").select("*").eq("salone_id", saloneId).order("ultima_visita", { ascending: false }),
      // Solo appuntamenti PASSATI (data <= oggi) e NON annullati → visite effettive
      leggiTutteLeRighe(() => supabase.from("prenotazioni").select("telefono_cliente, data, ora, prezzo, nomi_servizi").eq("salone_id", saloneId).neq("stato", "annullato").lte("data", oggi).order("data", { ascending: false }).order("id")),
    ]);

    // Conta visite, spesa e storico per numero di telefono (normalizzato)
    const visitMap = {}, spesaMap = {}, storicoMap = {};
    (prenDb || []).forEach(p => {
      const tel = normalizzaTel(p.telefono_cliente);
      if (!tel) return;
      visitMap[tel] = (visitMap[tel] || 0) + 1;
      spesaMap[tel] = (spesaMap[tel] || 0) + (p.prezzo || 0);
      if (!storicoMap[tel]) storicoMap[tel] = [];
      storicoMap[tel].push({ data: p.data, ora: p.ora, prezzo: p.prezzo, servizio: p.nomi_servizi || "Servizio" });
    });

    if (clientiDb) {
      setClienti(clientiDb.map(c => {
        const telNorm = normalizzaTel(c.telefono);
        const visite = visitMap[telNorm] || 0;
        return {
          id: c.id,
          nome: c.nome || "",
          tel: c.telefono || "",
          email: c.email || "",
          visite,
          totaleSpeso: spesaMap[telNorm] || 0,
          ultimaVisita: c.ultima_visita || null,
          storico: storicoMap[telNorm] || [],
          note: c.note || "",
          dataNascita: c.data_nascita || "",
          fedelta: Math.floor(visite / 2),
        };
      }).sort((a, b) => a.nome.localeCompare(b.nome, "it")));
    }
  };

  const apriDettaglioCliente = (c) => {
    setClienteDettaglio({ ...c });
    setEditNote(c.note || "");
    setEditNascita(c.dataNascita || "");
    setEditTel(c.tel || "");
    setEditEmail(c.email || "");
  };

  const salvaDettaglioCliente = async () => {
    if (!clienteDettaglio) return;
    setSalvandoCliente(true);
    setErroreCliente("");
    try {
      const { error } = await supabase.from("clienti").update({
        note: editNote,
        telefono: editTel,
        email: editEmail || null,
      }).eq("id", clienteDettaglio.id);

      if (error) {
        setErroreCliente(`Errore: ${error.message}`);
        return;
      }

      // Se il telefono è cambiato, riallinea le prenotazioni passate al nuovo numero
      // così lo storico visite rimane collegato al cliente.
      const telVecchio = clienteDettaglio.tel;
      if (telVecchio && editTel && editTel !== telVecchio && salone.dbId) {
        await supabase.from("prenotazioni")
          .update({ telefono_cliente: editTel })
          .eq("salone_id", salone.dbId)
          .eq("telefono_cliente", telVecchio);
      }

      // data_nascita opzionale (ignora errore se la colonna non esiste ancora)
      try {
        await supabase.from("clienti").update({ data_nascita: editNascita || null }).eq("id", clienteDettaglio.id);
      } catch (e) { /* colonna data_nascita non ancora creata su Supabase */ }

      setClienti(clienti.map(c => c.id === clienteDettaglio.id
        ? { ...c, note: editNote, dataNascita: editNascita, tel: editTel, email: editEmail }
        : c
      ));
      setClienteDettaglio(prev => ({ ...prev, note: editNote, dataNascita: editNascita, tel: editTel, email: editEmail }));
      setSalvatoOk(true);
      setTimeout(() => setSalvatoOk(false), 2500);
    } catch (err) {
      setErroreCliente(`Errore: ${err.message}`);
    } finally {
      setSalvandoCliente(false);
    }
  };

  // GESTIONE NUOVO CLIENTE / ELIMINA CLIENTE
  const [modalNuovoCliente, setModalNuovoCliente] = useState(false);
  const [nuovoCliente, setNuovoCliente] = useState({ nome: "", tel: "", note: "" });
  const [confermaEliminaCliente, setConfermaEliminaCliente] = useState(null);

  const aggiungiCliente = async () => {
    if (!nuovoCliente.nome.trim() || !nuovoCliente.tel.trim()) return;
    const saloneId = salone.dbId;
    if (saloneId) {
      const { data: ins } = await supabase.from("clienti").insert({
        salone_id: saloneId,
        nome: nuovoCliente.nome.trim(),
        telefono: normalizzaTel(nuovoCliente.tel),
        note: nuovoCliente.note.trim(),
        visite: 0,
      }).select().single();
      if (ins) {
        setClienti([{ id: ins.id, nome: ins.nome, tel: ins.telefono, email: ins.email || "", visite: 0, totaleSpeso: 0, ultimaVisita: null, note: ins.note || "", fedelta: 0 }, ...clienti]);
      }
    } else {
      setClienti([{ id: Date.now(), nome: nuovoCliente.nome.trim(), tel: nuovoCliente.tel.trim(), note: nuovoCliente.note.trim(), visite: 0, totaleSpeso: 0, ultimaVisita: null, fedelta: 0 }, ...clienti]);
    }
    setNuovoCliente({ nome: "", tel: "", note: "" });
    setModalNuovoCliente(false);
  };

  const eseguiEliminaCliente = async () => {
    if (!confermaEliminaCliente) return;
    await supabase.from("clienti").delete().eq("id", confermaEliminaCliente);
    setClienti(clienti.filter(c => c.id !== confermaEliminaCliente));
    setConfermaEliminaCliente(null);
  };

  // EXPORT CLIENTI — genera un CSV scaricabile dall'anagrafica corrente
  const esportaClienti = () => {
    const escapeCSV = (val) => {
      const s = String(val ?? "");
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const intestazione = ["Nome", "Telefono", "Email", "Note", "Visite", "Totale speso"];
    const righe = clienti.map(c => [c.nome, c.tel, c.email || "", c.note || "", c.visite || 0, c.totaleSpeso || 0]);
    const csv = [intestazione, ...righe].map(r => r.map(escapeCSV).join(",")).join("\n");
    const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `clienti-${salone.nome || "prenoty"}.csv`.replace(/\s+/g, "-").toLowerCase();
    a.click();
    URL.revokeObjectURL(url);
  };

  // IMPORT CLIENTI — parsing CSV, anteprima e conferma
  const [modalImportaClienti, setModalImportaClienti] = useState(false);
  const [importAnteprima, setImportAnteprima] = useState(null); // { nuovi: [], duplicati: number }
  const [importInCorso, setImportInCorso] = useState(false);

  const parseCSV = (testo) => {
    const righe = testo.split(/\r\n|\n|\r/).filter(r => r.trim() !== "");
    const parseRiga = (riga) => {
      const campi = [];
      let campo = "", dentroVirgolette = false;
      for (let i = 0; i < riga.length; i++) {
        const ch = riga[i];
        if (ch === '"') {
          if (dentroVirgolette && riga[i + 1] === '"') { campo += '"'; i++; }
          else dentroVirgolette = !dentroVirgolette;
        } else if (ch === "," && !dentroVirgolette) {
          campi.push(campo); campo = "";
        } else campo += ch;
      }
      campi.push(campo);
      return campi.map(c => c.trim());
    };
    if (righe.length === 0) return [];
    const intestazioni = parseRiga(righe[0]).map(h => h.toLowerCase().replace(/\s+/g, ""));
    const trovaCampo = (aliases) => intestazioni.findIndex(h => aliases.includes(h));
    const idxNome = trovaCampo(["nome", "nomecliente", "name"]);
    const idxTel = trovaCampo(["telefono", "tel", "cellulare", "phone", "numero"]);
    const idxEmail = trovaCampo(["email", "mail", "e-mail"]);
    const idxNote = trovaCampo(["note", "notes", "allergie", "preferenze"]);
    if (idxNome === -1 || idxTel === -1) return null; // colonne minime non trovate
    return righe.slice(1).map(riga => {
      const campi = parseRiga(riga);
      return {
        nome: campi[idxNome]?.trim() || "",
        tel: campi[idxTel]?.trim() || "",
        email: idxEmail >= 0 ? campi[idxEmail]?.trim() || "" : "",
        note: idxNote >= 0 ? campi[idxNote]?.trim() || "" : "",
      };
    }).filter(c => c.nome && c.tel);
  };

  const gestisciFileImport = (file) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const righe = parseCSV(e.target.result);
      if (righe === null) {
        alert("File non riconosciuto. Assicurati che il CSV contenga almeno le colonne \"Nome\" e \"Telefono\".");
        return;
      }
      const telEsistenti = new Set(clienti.map(c => normalizzaTel(c.tel)).filter(Boolean));
      const visti = new Set();
      let duplicati = 0;
      const nuovi = [];
      righe.forEach(r => {
        const telNorm = normalizzaTel(r.tel);
        if (!telNorm || telEsistenti.has(telNorm) || visti.has(telNorm)) { duplicati++; return; }
        visti.add(telNorm);
        nuovi.push(r);
      });
      setImportAnteprima({ nuovi, duplicati });
    };
    reader.readAsText(file);
  };

  const confermaImportClienti = async () => {
    if (!importAnteprima || importAnteprima.nuovi.length === 0) return;
    setImportInCorso(true);
    const saloneId = salone.dbId;
    if (saloneId) {
      const daInserire = importAnteprima.nuovi.map(c => ({
        salone_id: saloneId,
        nome: c.nome,
        telefono: normalizzaTel(c.tel),
        email: c.email || null,
        note: c.note || "",
        visite: 0,
      }));
      const { data: inseriti, error } = await supabase.from("clienti").insert(daInserire).select();
      if (error) {
        alert(`Errore durante l'importazione: ${error.message}`);
        setImportInCorso(false);
        return;
      }
      const nuoviClienti = (inseriti || []).map(ins => ({ id: ins.id, nome: ins.nome, tel: ins.telefono, email: ins.email || "", visite: 0, totaleSpeso: 0, ultimaVisita: null, note: ins.note || "", fedelta: 0 }));
      setClienti(prev => [...nuoviClienti, ...prev].sort((a, b) => a.nome.localeCompare(b.nome, "it")));
    } else {
      const nuoviClienti = importAnteprima.nuovi.map(c => ({ id: Date.now() + Math.random(), nome: c.nome, tel: c.tel, email: c.email || "", note: c.note || "", visite: 0, totaleSpeso: 0, ultimaVisita: null, fedelta: 0 }));
      setClienti(prev => [...nuoviClienti, ...prev]);
    }
    setImportInCorso(false);
    setImportAnteprima(null);
    setModalImportaClienti(false);
  };

  // PRENOTAZIONI
  const [prenotazioni, setPrenotazioni] = useState([]);

  const oggiStr = new Date().toISOString().split("T")[0];

  const filtraPrenotazioni = () => {
    let f = prenotazioni;
    if (filtroCard === "pagati") { return f.filter(p => p.pagamento === "pagato").sort((a, b) => (a.data + a.ora).localeCompare(b.data + b.ora)); }
    if (saltaData) f = f.filter(p => p.data === saltaData);
    else if (vista === "oggi") f = f.filter(p => p.data === oggiStr);
    else if (vista === "settimana") f = f.filter(p => p.data >= oggiStr);
    if (filtro) f = f.filter(p => p.cliente.toLowerCase().includes(filtro.toLowerCase()) || p.servizio.toLowerCase().includes(filtro.toLowerCase()));
    return f.sort((a, b) => (a.data + a.ora).localeCompare(b.data + b.ora));
  };

  const prenOggi = prenotazioni.filter(p => p.data === oggiStr);
  const incassoOggi = prenOggi.reduce((s, p) => s + p.prezzo, 0);
  const [breakdownIncassoAperto, setBreakdownIncassoAperto] = useState(false);
  const prenOggiSalone = prenOggi.filter(p => (p.metodoPagamento || "salone") === "salone");
  const prenOggiBonifico = prenOggi.filter(p => p.metodoPagamento === "bonifico");
  const prenOggiOnline = prenOggi.filter(p => p.metodoPagamento === "carta");
  const incassoOggiSalone = prenOggiSalone.reduce((s, p) => s + p.prezzo, 0);
  const incassoOggiBonifico = prenOggiBonifico.reduce((s, p) => s + p.prezzo, 0);
  const incassoOggiBonificoConfermato = prenOggiBonifico.filter(p => p.bonificoConfermato).reduce((s, p) => s + p.prezzo, 0);
  const incassoOggiOnline = prenOggiOnline.reduce((s, p) => s + p.prezzo, 0);
  const pagatiOggi = prenOggi.filter(p => p.pagamento === "pagato").reduce((s, p) => s + p.prezzo, 0);
  const nuoveNotifiche = prenotazioni.filter(p => p.nuovo).length;

  // Dropdown notifiche (campanella)
  const [notificheAperte, setNotificheAperte] = useState(false);

  // AudioContext persistente — sbloccato su click/touchstart e mantenuto vivo
  // iOS e Android auto-sospendono AudioContext dopo inattività; senza gesto
  // ctx.resume() fallisce silenziosamente → nessun suono alla notifica.
  // Fix: sblocca su touchstart (più affidabile di click su mobile),
  //      ri-sblocca quando l'app torna in foreground (visibilitychange),
  //      e manda un ping silenzioso ogni 25s per impedire la sospensione.
  const audioCtxRef = useRef(null);
  useEffect(() => {
    const sblocca = async () => {
      try {
        if (!audioCtxRef.current) {
          audioCtxRef.current = new (window.AudioContext || window.webkitAudioContext)();
        }
        if (audioCtxRef.current.state === "suspended") {
          await audioCtxRef.current.resume();
        }
      } catch(e) {}
    };

    // Sblocca su primo gesto (touchstart = più reattivo su mobile rispetto a click)
    document.addEventListener("touchstart", sblocca, { passive: true });
    document.addEventListener("click", sblocca);

    // Ri-sblocca quando l'app torna in foreground (dopo lock screen / cambio app)
    const onVisible = () => { if (document.visibilityState === "visible") sblocca(); };
    document.addEventListener("visibilitychange", onVisible);

    // Ping silenzioso ogni 25s — impedisce a iOS/Android di sospendere il contesto
    const keepAlive = setInterval(() => {
      try {
        const ctx = audioCtxRef.current;
        if (ctx && ctx.state === "running") {
          const buf = ctx.createBuffer(1, 1, 22050);
          const src = ctx.createBufferSource();
          src.buffer = buf;
          src.connect(ctx.destination);
          src.start();
        }
      } catch(e) {}
    }, 25000);

    return () => {
      document.removeEventListener("touchstart", sblocca);
      document.removeEventListener("click", sblocca);
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(keepAlive);
    };
  }, []);

  // Suoni disponibili per le notifiche
  const SUONI = [
    { id: "ding",     label: "Ding ding",  Icon: Bell },
    { id: "singolo",  label: "Singolo",    Icon: Music2 },
    { id: "nova",     label: "Nova",       Icon: Sparkles },
    { id: "whatsapp", label: "Messaggio",  Icon: MessageSquare },
    { id: "matrix",   label: "Matrix",     Icon: Zap },
  ];

  const suonaCampanella = async (tipo) => {
    try {
      if (!audioCtxRef.current) {
        audioCtxRef.current = new (window.AudioContext || window.webkitAudioContext)();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === "suspended") await ctx.resume();
      const t = ctx.currentTime;
      const suono = tipo || salone.suonoNotifica || "ding";

      const nota = (freq, start, dur, vol = 0.25, type = "sine") => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain); gain.connect(ctx.destination);
        osc.frequency.value = freq; osc.type = type;
        gain.gain.setValueAtTime(0, t + start);
        gain.gain.linearRampToValueAtTime(vol, t + start + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, t + start + dur);
        osc.start(t + start); osc.stop(t + start + dur);
      };

      if (suono === "ding")     { nota(880, 0, 0.5); nota(1100, 0.18, 0.5); }
      if (suono === "singolo")  { nota(1046, 0, 0.8); }
      if (suono === "nova")     { [523,659,784,1047].forEach((f,i) => nota(f, i*0.06, 0.5, 0.22, "triangle")); }
      if (suono === "whatsapp") { nota(800, 0, 0.12); nota(1000, 0.13, 0.12); nota(800, 0.26, 0.2); }
      if (suono === "matrix")   { [1400,1100,880,660,520,380].forEach((f,i) => nota(f, i*0.055, 0.12, 0.18)); }

      // Vibrazione Android (iOS la ignora silenziosamente)
      if (navigator.vibrate) navigator.vibrate([150, 80, 150]);
    } catch(e) {}
  };

  // Banner successo pagamento Stripe
  const [bannerStripe, setBannerStripe] = useState(() => {
    const p = new URLSearchParams(window.location.search);
    return p.get("abbonamento") === "success" ? "success" : p.get("abbonamento") === "cancel" ? "cancel" : null;
  });
  useEffect(() => {
    if (bannerStripe) {
      // Pulisce il parametro dall'URL senza reload
      const url = new URL(window.location.href);
      url.searchParams.delete("abbonamento");
      window.history.replaceState({}, "", url.toString());
      const t = setTimeout(() => setBannerStripe(null), 6000);
      return () => clearTimeout(t);
    }
  }, [bannerStripe]);

  // PERIODO DI PROVA — calcola giorni rimasti e gestisce blocco/banner
  const giorniProvaRimasti = (() => {
    if (salone.abbonamentoAttivo) return null; // già pagato, non serve
    if (!salone.provaScadeIl) return null;
    const diff = new Date(salone.provaScadeIl) - new Date();
    return Math.ceil(diff / (1000 * 60 * 60 * 24));
  })();

  // Redirect a /blocco se l'account è stato sospeso dall'admin, o se la prova è scaduta e non ha pagato
  useEffect(() => {
    if (!salone.dbId) return; // aspetta che i dati siano caricati
    if (salone.statoAbbonamento === "sospeso") {
      navigate("/blocco");
      return;
    }
    if (salone.abbonamentoAttivo) return; // ha pagato, ok
    // Uso gratis concesso dall'admin: "a vita" passa sempre, a tempo passa finché la data non è arrivata
    if (salone.pianoSpeciale && (salone.pianoSpeciale === "lifetime" || giorniProvaRimasti === null || giorniProvaRimasti > 0)) return;
    if (giorniProvaRimasti !== null && giorniProvaRimasti <= 0) {
      navigate("/blocco");
    }
  }, [salone.dbId, salone.statoAbbonamento, salone.abbonamentoAttivo, salone.pianoSpeciale, giorniProvaRimasti, navigate]);

  // Ref per salone.dbId — usato in handler asincroni senza stale closure
  const saloneIdRef = useRef(null);
  useEffect(() => { saloneIdRef.current = salone.dbId; }, [salone.dbId]);

  // Ref per il suono selezionato — evita stale closure nel Realtime callback
  const suonoRef = useRef("ding");
  useEffect(() => {
    suonoRef.current = salone.suonoNotifica || "ding";
  }, [salone.suonoNotifica]);

  // Rilevamento nuove notifiche — solo conteggio badge, il suono lo fa il Realtime
  const prevNotifiche = useRef(null);
  useEffect(() => {
    if (prevNotifiche.current === null) {
      prevNotifiche.current = nuoveNotifiche;
      return;
    }
    prevNotifiche.current = nuoveNotifiche;
  }, [nuoveNotifiche]);

  // REALTIME — ascolta nuove prenotazioni senza ricaricare la pagina
  useEffect(() => {
    if (!salone.dbId) return;

    const channel = supabase
      .channel(`prenotazioni-salone-${salone.dbId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "prenotazioni",
          filter: `salone_id=eq.${salone.dbId}`,
        },
        (payload) => {
          const p = payload.new;
          const nuovaPren = {
            id: p.id,
            cliente: p.nome_cliente,
            tel: p.telefono_cliente,
            email: p.email_cliente || "",
            servizio: p.nomi_servizi || "Servizio",
            durata: p.durata_totale || 30,
            prezzo: p.prezzo || 0,
            data: p.data,
            ora: p.ora?.slice(0, 5) || "",
            stato: p.stato || "confermato",
            pagamento: "salone",
            metodoPagamento: p.metodo_pagamento || "salone",
            bonificoConfermato: p.bonifico_confermato ?? false,
            codiceBonifico: p.codice_bonifico || null,
            staffId: p.staff_id || 1,
            staff_id: p.staff_id ?? null,
            pausa: p.pausa_totale || 0,
            nuovo: true,
            note: p.note || "",
            extraDescrizione: p.extra_descrizione || "",
            extraImporto: p.extra_importo || 0,
            creatoIl: p.created_at || null,
          };
          setPrenotazioni(prev => [nuovaPren, ...prev]);
          suonaCampanella(suonoRef.current);
        }
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [salone.dbId]);

  // REALTIME — ascolta nuove recensioni in tempo reale
  useEffect(() => {
    if (!salone.dbId) return;
    const channel = supabase
      .channel(`recensioni-salone-${salone.dbId}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "saloni", filter: `id=eq.${salone.dbId}` },
        (payload) => {
          const nuoveRecensioni = payload.new?.recensioni;
          if (!Array.isArray(nuoveRecensioni)) return;
          setRecensioni(prev => {
            if (nuoveRecensioni.length > prev.length) {
              // setTimeout per uscire dal ciclo di render prima di suonare
              setTimeout(() => suonaCampanella(suonoRef.current), 0);
            }
            return nuoveRecensioni;
          });
        }
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [salone.dbId]);

  // iOS PWA — riconnette Realtime e ricarica prenotazioni quando l'app torna in foreground
  useEffect(() => {
    const handleVisibilityChange = async () => {
      if (document.visibilityState !== "visible") return;
      const dbId = saloneIdRef.current;
      if (!dbId) return;

      // 1. Rinnova la sessione (evita logout dopo background)
      await supabase.auth.getSession();

      // 2. Ricarica prenotazioni perse durante il background
      const { data: prenDb } = await leggiTutteLeRighe(() => supabase
        .from("prenotazioni").select("*").eq("salone_id", dbId).order("created_at", { ascending: false }).order("id"));
      if (prenDb) {
        const letteDb_raw = await supabase.from("saloni").select("notifiche_lette").eq("id", dbId).maybeSingle();
        const letteDb = Array.isArray(letteDb_raw.data?.notifiche_lette) ? letteDb_raw.data.notifiche_lette : [];
        const letteStorage = JSON.parse(localStorage.getItem("prenoty_notifiche_lette") || "[]");
        const letteSet = new Set([...letteDb, ...letteStorage]);
        setPrenotazioni(prenDb.map(p => ({
          id: p.id,
          cliente: p.nome_cliente,
          tel: p.telefono_cliente,
          email: p.email_cliente || "",
          servizio: p.nomi_servizi || "Servizio",
          durata: p.durata_totale || 30,
          prezzo: p.prezzo || 0,
          data: p.data,
          ora: p.ora?.slice(0, 5) || "",
          stato: p.stato || "confermato",
          pagamento: "salone",
          metodoPagamento: p.metodo_pagamento || "salone",
          bonificoConfermato: p.bonifico_confermato ?? false,
          codiceBonifico: p.codice_bonifico || null,
          staffId: p.staff_id || 1,
          staff_id: p.staff_id ?? null,
          pausa: p.pausa_totale || 0,
          nuovo: !letteSet.has(p.id),
          note: p.note || "",
          extraDescrizione: p.extra_descrizione || "",
          extraImporto: p.extra_importo || 0,
          creatoIl: p.created_at || null,
        })));
      }

      // 3. Riconnette il canale Realtime se disconnesso
      supabase.getChannels().forEach(ch => {
        if (ch.state !== "joined") ch.subscribe();
      });
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, []);

  // Segna notifica come letta — salva in saloni.notifiche_lette (cross-device) + localStorage
  const segnaLetta = async (id) => {
    setPrenotazioni(prenotazioni.map(p => p.id === id ? { ...p, nuovo: false } : p));

    // 1. localStorage: immediato, funziona offline
    const letteStorage = JSON.parse(localStorage.getItem("prenoty_notifiche_lette") || "[]");
    if (!letteStorage.includes(id)) {
      localStorage.setItem("prenoty_notifiche_lette", JSON.stringify([...letteStorage, id]));
    }

    // 2. Supabase su saloni.notifiche_lette: sincronizza tutti i dispositivi
    if (salone.dbId) {
      const { data: saloneAttuale } = await supabase
        .from("saloni").select("notifiche_lette").eq("id", salone.dbId).maybeSingle();
      const letteDb = Array.isArray(saloneAttuale?.notifiche_lette) ? saloneAttuale.notifiche_lette : [];
      if (!letteDb.includes(id)) {
        await supabase.from("saloni")
          .update({ notifiche_lette: [...letteDb, id] })
          .eq("id", salone.dbId);
      }
    }
  };

  const listaNotifiche = [
    ...prenotazioni.filter(p => p.nuovo).map(p => ({
      tipo: "prenotazione",
      icon: Calendar,
      titolo: `Nuova prenotazione: ${p.cliente}`,
      sottotitolo: `${p.servizio} · ${p.data} ore ${p.ora}`,
      data: p.data,
      onClick: () => { setSezione("agenda"); setNotificheAperte(false); setDettaglio(p); segnaLetta(p.id); },
    })),
    ...recensioni.filter(r => !r.rispostaProprietario).slice(0, 3).map(r => ({
      tipo: "recensione",
      icon: Star,
      titolo: `Nuova recensione da ${r.nome}`,
      sottotitolo: `${r.stelle} stelle · "${r.testo.slice(0, 50)}${r.testo.length > 50 ? '...' : ''}"`,
      data: r.data,
      onClick: () => { setSezione("recensioni"); setNotificheAperte(false); },
    })),
  ];
  const oggi = new Date();
  const incassoMese = prenotazioni
    .filter(p => { if (!p.data) return false; const d = new Date(p.data); return d.getMonth() === oggi.getMonth() && d.getFullYear() === oggi.getFullYear() && p.stato !== "annullato"; })
    .reduce((s, p) => s + (p.prezzo || 0), 0);

  // Stato navigazione mesi nel Report
  const [meseReport, setMeseReport] = useState({ mese: oggi.getMonth(), anno: oggi.getFullYear() });
  const nomiMesi = ["Gennaio","Febbraio","Marzo","Aprile","Maggio","Giugno","Luglio","Agosto","Settembre","Ottobre","Novembre","Dicembre"];
  const mesePrec = () => setMeseReport(m => m.mese === 0 ? { mese: 11, anno: m.anno - 1 } : { mese: m.mese - 1, anno: m.anno });
  const meseSucc = () => setMeseReport(m => m.mese === 11 ? { mese: 0, anno: m.anno + 1 } : { mese: m.mese + 1, anno: m.anno });
  const isMeseCorrente = meseReport.mese === oggi.getMonth() && meseReport.anno === oggi.getFullYear();

  const cancella = async (id) => {
    const pren = prenotazioni.find(p => p.id === id);
    // Rimuove subito dalla UI
    setPrenotazioni(prenotazioni.filter(p => p.id !== id));
    setDettaglio(null);
    // Invia email di cancellazione al cliente E notifica al titolare (fire-and-forget)
    if (pren?.email || salone.email) {
      (async () => {
      const { data: { session: sessioneMail } } = await supabase.auth.getSession();
      fetch("/api/send-cancellation-email", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${sessioneMail?.access_token || ""}` },
        body: JSON.stringify({
          salone_id: salone.dbId,
          emailCliente: pren?.email || null,
          emailTitolare: salone.email || null,
          nomeCliente: pren.cliente,
          telefonoCliente: pren.tel || null,
          nomeSalone: salone.nome,
          servizi: pren.servizio,
          data: pren.data,
          ora: pren.ora,
          slugSalone: salone.slug,
        }),
      }).catch(() => {});
      })();
    }
    // Elimina da Supabase (permanente)
    const { error } = await supabase.from("prenotazioni").delete().eq("id", id);
    if (error) {
      console.error("Errore cancellazione:", error);
      alert(`Errore: ${error.message}`);
    }
  };

  const apriModifica = () => {
    if (!dettaglio) return;
    const nomi = (dettaglio.servizio || "").split(",").map(s => s.trim()).filter(Boolean);
    setDetEditServizi(nomi);
    setDetEditPrezzoExtra(0);
    setDetEditDescExtra(dettaglio.extraDescrizione || "");
    setDetEditNote(dettaglio.note || "");
    setDetEditMode(true);
  };

  const salvaModifica = async () => {
    if (!dettaglio) return;
    setDetEditSaving(true);
    const nuoviServizi = detEditServizi.join(", ");
    const prezzoBase = detEditServizi.reduce((acc, nome) => {
      const s = servizi.find(s => s.nome?.trim().toLowerCase() === nome.toLowerCase());
      return acc + (s?.prezzo || 0);
    }, 0);
    const nuovoPrezzo = prezzoBase + Number(detEditPrezzoExtra || 0);
    const { error } = await supabase.from("prenotazioni").update({
      nomi_servizi: nuoviServizi,
      prezzo: nuovoPrezzo,
      note: detEditNote,
      extra_descrizione: detEditDescExtra,
      extra_importo: Number(detEditPrezzoExtra || 0),
    }).eq("id", dettaglio.id);
    if (error) {
      alert(`Errore: ${error.message}`);
      setDetEditSaving(false);
      return;
    }
    setPrenotazioni(prev => prev.map(p => p.id === dettaglio.id
      ? { ...p, servizio: nuoviServizi, prezzo: nuovoPrezzo, note: detEditNote, extraDescrizione: detEditDescExtra, extraImporto: Number(detEditPrezzoExtra || 0) }
      : p
    ));
    setDettaglio(prev => ({ ...prev, servizio: nuoviServizi, prezzo: nuovoPrezzo, note: detEditNote, extraDescrizione: detEditDescExtra, extraImporto: Number(detEditPrezzoExtra || 0) }));
    setDetEditMode(false);
    setDetEditSaving(false);
  };

  const [salvandoBonifico, setSalvandoBonifico] = useState(false);
  const toggleBonificoConfermato = async () => {
    if (!dettaglio) return;
    setSalvandoBonifico(true);
    const nuovoValore = !dettaglio.bonificoConfermato;
    const { error } = await supabase.from("prenotazioni").update({ bonifico_confermato: nuovoValore }).eq("id", dettaglio.id);
    if (error) {
      alert(`Errore: ${error.message}`);
      setSalvandoBonifico(false);
      return;
    }
    setPrenotazioni(prev => prev.map(p => p.id === dettaglio.id ? { ...p, bonificoConfermato: nuovoValore } : p));
    setDettaglio(prev => ({ ...prev, bonificoConfermato: nuovoValore }));
    setSalvandoBonifico(false);
  };

  const fmtData = (d) => {
    const date = new Date(d);
    const g = ["Dom", "Lun", "Mar", "Mer", "Gio", "Ven", "Sab"];
    const m = ["Gen", "Feb", "Mar", "Apr", "Mag", "Giu", "Lug", "Ago", "Set", "Ott", "Nov", "Dic"];
    return `${g[date.getDay()]} ${date.getDate()} ${m[date.getMonth()]}`;
  };

  const staffDi = (id) => staff.find(s => s.id === id);
  const visibili = filtraPrenotazioni();

  // Espande un appuntamento multi-servizio in righe separate, ognuna con il suo orario
  const espandiServizi = (p) => {
    const nomi = (p.servizio || "").split(",").map(s => s.trim()).filter(Boolean)
      .sort((a, b) => {
        const da = servizi.find(s => s.nome?.trim().toLowerCase() === a.toLowerCase())?.durata || 0;
        const db = servizi.find(s => s.nome?.trim().toLowerCase() === b.toLowerCase())?.durata || 0;
        return db - da;
      });
    if (nomi.length <= 1) return [{ ...p, _prenOrig: p, _subIdx: 0, _subCount: 1 }];
    const [oreStr, minStr] = (p.ora || "00:00").split(":");
    let minTot = parseInt(oreStr) * 60 + parseInt(minStr || 0);
    return nomi.map((nome, i) => {
      const sDb = servizi.find(s => s.nome?.trim().toLowerCase() === nome.toLowerCase());
      const durata = sDb?.durata || Math.round((p.durata || 30) / nomi.length);
      const prezzo = sDb?.prezzo || 0;
      const ore = Math.floor(minTot / 60);
      const min = minTot % 60;
      const ora = `${String(ore).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
      minTot += durata;
      return { ...p, servizio: nome, durata, prezzo, ora, _prenOrig: p, _subIdx: i, _subCount: nomi.length };
    });
  };
  const visibiliEspansi = visibili.flatMap(espandiServizi).sort((a, b) => (a.data + a.ora).localeCompare(b.data + b.ora));

  const staffIconPerTipo = { parrucchiere: Scissors, estetista: Sparkles, spa: Flower2, generico: Users };
  const staffIcon = staffIconPerTipo[tipoAttivita] || Users;

  const menuItems = [
    { id: "agenda", label: "Agenda", icon: Calendar },
    { id: "clienti", label: "Clienti", icon: Users },
    { id: "servizi", label: "Servizi", icon: Package },
    { id: "staff", label: "Staff", icon: staffIcon },
    { id: "recensioni", label: "Recensioni", icon: Star },
    { id: "report", label: "Report", icon: BarChart3 },
    { id: "impostazioni", label: "Impostazioni", icon: Settings },
  ];

  return (
    <div className={"min-h-screen flex" + (tema === "chiaro" ? " root-viola" : " root-scuro")} style={{ backgroundColor: T.bg, fontFamily: "'DM Sans', 'Helvetica Neue', sans-serif", color: T.text }}>
      <style>{`@media (min-width: 768px) { .root-viola { background-color: #4a3cb5 !important; } .root-viola > .cont-viola { margin: 8px 8px 8px 0; border-radius: 16px; overflow: hidden; background-color: #fff; } .root-scuro { background-color: #1c1a35 !important; } .root-scuro > .cont-viola { margin: 8px 8px 8px 0; border-radius: 16px; overflow: hidden; background-color: #12102a; } .root-scuro .hd-col { background-color: transparent !important; } }
@media (max-width: 767px) {
.root-viola .hd-col { background-color: #4a3cb5 !important; border-bottom-width: 0 !important; }
.root-viola .hd-nome { color: #fff !important; }
.root-viola .hd-col .hd-btn { color: #fff !important; border-color: rgba(255,255,255,.4) !important; }
.root-viola .tab-mobile { background-color: #4a3cb5 !important; border-bottom-width: 0 !important; padding: 6px 6px 8px !important; gap: 2px; }
.root-viola .tab-mobile > button { color: rgba(255,255,255,.75) !important; border-bottom-width: 0 !important; border-radius: 12px; }
.root-viola .tab-mobile > button.tab-attivo { color: #fff !important; background-color: rgba(255,255,255,.2) !important; font-weight: 500; }
.root-viola .tab-fine { border-left-color: rgba(255,255,255,.3) !important; }
.root-viola .tab-fine a { color: #7ff0c9 !important; }
.root-viola .tab-fine button { color: rgba(255,255,255,.85) !important; }
.root-scuro .hd-col { border-bottom-width: 0 !important; }
.root-scuro .tab-mobile { border-bottom-width: 0 !important; padding: 6px 6px 8px !important; gap: 2px; }
.root-scuro .tab-mobile > button { color: rgba(240,238,255,.6) !important; border-bottom-width: 0 !important; border-radius: 12px; }
.root-scuro .tab-mobile > button.tab-attivo { color: #f0eeff !important; background-color: rgba(255,255,255,.12) !important; font-weight: 500; }
}`}</style>
      {/* SIDEBAR */}
      <aside className={"hidden md:flex flex-col w-56 border-r" + (tema === "chiaro" ? " side-viola" : " side-scuro")} style={{ backgroundColor: T.card, borderColor: T.border }}>
        <style>{`.side-viola { background-color: #4a3cb5 !important; border-color: transparent !important; }
.side-viola .side-logo { background: transparent !important; border-color: rgba(255,255,255,.2) !important; border-bottom-width: 0 !important; }
.side-viola .side-nome { color: #fff !important; }
.side-viola nav button { color: rgba(255,255,255,.85) !important; background-color: transparent !important; transition: background-color .15s; }
.side-viola nav button:hover { background-color: rgba(255,255,255,.12) !important; }
.side-viola nav button.side-attivo { background-color: rgba(255,255,255,.2) !important; color: #fff !important; }
.side-viola .side-foot { border-color: rgba(255,255,255,.2) !important; border-top-width: 0 !important; }
.side-viola .side-foot > button { color: rgba(255,255,255,.85) !important; transition: background-color .15s; }
.side-viola .side-foot > button:hover { background-color: rgba(255,255,255,.12) !important; }
.side-viola .side-foot > button.side-assist { color: #7ff0c9 !important; }
.side-viola .side-foot a { color: rgba(255,255,255,.75) !important; }
.side-scuro { border-color: transparent !important; }
.side-scuro .side-logo { background: transparent !important; border-bottom-width: 0 !important; }
.side-scuro .side-foot { border-top-width: 0 !important; }
.side-scuro nav button, .side-scuro .side-foot > button { transition: background-color .15s; }
.side-scuro nav button:not(.side-attivo):hover, .side-scuro .side-foot > button:hover { background-color: rgba(255,255,255,.1) !important; }`}</style>
        <div className="side-logo p-5 border-b" style={{ borderColor: T.border, background: `linear-gradient(135deg, ${T.accent}18 0%, ${T.card} 100%)` }}>
          <div className="flex items-center gap-3">
            {salone.logo ? (
              <img src={salone.logo} alt="Logo" className="w-12 h-12 object-cover rounded-2xl flex-shrink-0" />
            ) : (
              <div style={{ width: 44, height: 44, borderRadius: 12, background: `linear-gradient(135deg, ${T.accent}, ${T.accent}99)`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                <IconaAttivita className="w-5 h-5" style={{ color: "#fff" }} />
              </div>
            )}
            <div>
              <div className="side-nome text-base font-semibold" style={{ color: T.text }}>{salone.nome}</div>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {menuItems.map(m => {
            const Icon = m.icon;
            const attivo = sezione === m.id;
            return (
              <button
                key={m.id}
                onClick={() => { if (m.id === "report") { setReportLocked(true); setReportPwdInput(""); setReportPwdError(false); } setSezione(m.id); }}
                className={"w-full flex items-center gap-3 px-3 py-2.5 text-sm transition" + (attivo ? " side-attivo" : "")}
                style={{
                  borderRadius: 10,
                  backgroundColor: attivo ? T.accent : "transparent",
                  color: attivo ? "#fff" : T.textSoft,
                  fontWeight: attivo ? 600 : 400,
                }}
              >
                <Icon className="w-4 h-4" />
                {m.label}
              </button>
            );
          })}
        </nav>

        <div className="side-foot p-3 border-t space-y-1" style={{ borderColor: T.border, position: "relative" }}>
          {/* POPUP ASSISTENZA */}
          {assistenzaAperta && (
            <div style={{ position: "absolute", bottom: "100%", left: 8, right: 8, marginBottom: 8, background: T.card, border: `1px solid ${T.border}`, borderRadius: 12, boxShadow: "0 8px 32px rgba(0,0,0,0.15)", overflow: "hidden", zIndex: 200 }}>
              <div style={{ background: "#25D366", color: "#fff", padding: "12px 14px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 600 }}>Assistenza</div>
                  <div style={{ fontSize: 11, opacity: 0.9 }}>Risposta entro 1 ora</div>
                </div>
                <button onClick={() => setAssistenzaAperta(false)} style={{ background: "transparent", border: "none", color: "#fff", cursor: "pointer", padding: 4, display: "flex" }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                </button>
              </div>
              <div style={{ padding: 10 }}>
                <p style={{ fontSize: 11, color: T.textSoft, margin: "2px 4px 10px", fontStyle: "italic" }}>Scegli un argomento per scriverci:</p>
                {[
                  { titolo: "Problema tecnico", testo: "Ciao, ho un problema con la dashboard e ho bisogno di aiuto." },
                  { titolo: "Abbonamento", testo: "Ciao, ho una domanda sul mio abbonamento." },
                  { titolo: "Suggerimento", testo: "Ciao, ho un suggerimento per migliorare l'app." },
                ].map((m, i) => (
                  <button key={i}
                    onClick={() => { window.open(`https://wa.me/393489259863?text=${encodeURIComponent(m.testo)}`, "_blank"); setAssistenzaAperta(false); }}
                    style={{ display: "block", width: "100%", textAlign: "left", padding: "10px 12px", marginBottom: 5, background: "transparent", border: `1px solid ${T.border}`, borderRadius: 8, color: T.text, fontSize: 13, cursor: "pointer" }}
                  >
                    <div style={{ fontWeight: 500, marginBottom: 1 }}>{m.titolo}</div>
                    <div style={{ fontSize: 11, color: T.textSoft }}>{m.testo}</div>
                  </button>
                ))}
              </div>
            </div>
          )}
          {/* BOTTONE ASSISTENZA WHATSAPP */}
          <button
            className="side-assist w-full flex items-center gap-3 px-3 py-2.5 text-sm transition"
            style={{ borderRadius: 10, color: "#25D366", background: assistenzaAperta ? "rgba(37,211,102,0.08)" : "transparent" }}
            onClick={() => setAssistenzaAperta(a => !a)}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/><path d="M12 0C5.373 0 0 5.373 0 12c0 2.138.563 4.143 1.543 5.881L.057 23.428a.75.75 0 00.921.921l5.547-1.486A11.952 11.952 0 0012 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 22c-1.907 0-3.693-.516-5.223-1.414l-.374-.217-3.882 1.04 1.04-3.882-.217-.374A9.956 9.956 0 012 12C2 6.477 6.477 2 12 2s10 4.477 10 10-4.477 10-10 10z"/></svg>
            Assistenza
          </button>
          <button
            className="w-full flex items-center gap-3 px-3 py-2.5 text-sm transition"
            style={{ color: T.textSoft, borderRadius: 10 }}
            onClick={async () => { await supabase.auth.signOut(); window.location.href = "/login"; }}
          >
            <LogOut className="w-4 h-4" />
            Esci
          </button>
          <div className="text-xs text-center pt-2 pb-1">
            <a href="https://prenoty.com" target="_blank" rel="noopener noreferrer" style={{ color: T.accent, letterSpacing: "0.05em", fontWeight: 500 }}>
              Powered by Prenoty
            </a>
          </div>
        </div>
      </aside>

      {/* CONTENT */}
      <div className="flex-1 flex flex-col min-w-0 cont-viola">
        {/* HEADER mobile + notifiche */}
        <header className="hd-col border-b px-4 md:px-8 py-4 flex items-center justify-between" style={{ backgroundColor: T.card, borderColor: T.border, paddingTop: "max(1rem, env(safe-area-inset-top))" }}>
          <style>{`@media (min-width: 1024px) { .hd-col { padding-left: max(2rem, calc((100% - 760px) / 2)) !important; padding-right: max(2rem, calc((100% - 760px) / 2)) !important; border-bottom-width: 0 !important; padding-bottom: 0.5rem !important; } .hd-col h2 { display: none; } .titolo-col { max-width: 760px; margin: 0.5rem auto 1.25rem auto; font-size: 28px; line-height: 34px; display: block !important; } .main-col { padding-top: 1rem !important; } }`}</style>
          <div className="md:hidden flex items-center gap-2">
            {salone.logo ? (
              <img src={salone.logo} alt="Logo" style={{ width: 28, height: 28, objectFit: "cover", borderRadius: 8 }} />
            ) : (
              <div style={{ width: 28, height: 28, borderRadius: 8, background: `linear-gradient(135deg, ${T.accent}, ${T.accent}99)`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                <IconaAttivita className="w-4 h-4" style={{ color: "#fff" }} />
              </div>
            )}
            <span className="hd-nome text-sm tracking-wider">{salone.nome.toUpperCase()}</span>
          </div>
          <h2 className="hidden md:block text-xl capitalize">{sezione}</h2>
          <div className="flex items-center gap-2 ml-auto">
            {/* AGGIORNA — ricarica i dati (mobile + desktop) */}
            <button
              onClick={aggiornaDati}
              title="Aggiorna"
              disabled={refreshing}
              className="hd-btn flex"
              style={{ background: "transparent", border: `1px solid ${T.border}`, borderRadius: "50%", cursor: "pointer", width: 36, height: 36, alignItems: "center", justifyContent: "center", color: T.textSoft }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ animation: refreshing ? "prenoty-spin 0.7s linear infinite" : "none" }}>
                <path d="M23 4v6h-6"/><path d="M1 20v-6h6"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>
              </svg>
            </button>
            <style>{`@keyframes prenoty-spin{from{transform:rotate(0)}to{transform:rotate(360deg)}}`}</style>
            {/* TOGGLE TEMA — icona luna/sole (mobile + desktop) */}
            <button
              className="hd-btn"
              onClick={() => setTema(tema === "chiaro" ? "scuro" : "chiaro")}
              title={tema === "chiaro" ? "Tema scuro" : "Tema chiaro"}
              style={{ background: "transparent", border: `1px solid ${T.border}`, borderRadius: "50%", cursor: "pointer", width: 36, height: 36, display: "flex", alignItems: "center", justifyContent: "center", color: T.textSoft }}
            >
              {tema === "chiaro" ? (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>
              ) : (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>
              )}
            </button>
            <div className="relative">
              <button
                onClick={() => setNotificheAperte(!notificheAperte)}
                className="hd-btn relative p-2 rounded transition"
                style={{ color: T.textSoft }}
                title="Notifiche"
              >
                <Bell className="w-5 h-5" />
                {listaNotifiche.length > 0 && (
                  <span className="absolute top-1 right-1 w-4 h-4 text-[10px] flex items-center justify-center rounded-full font-bold"
                    style={{
                      backgroundColor: tema === "scuro" ? "#5de279" : T.accent,
                      color: tema === "scuro" ? "#1a1730" : "#fff",
                    }}>
                    {listaNotifiche.length}
                  </span>
                )}
              </button>
              {notificheAperte && (
                <>
                  <div onClick={() => setNotificheAperte(false)} style={{ position: "fixed", inset: 0, zIndex: 50 }} />
                  <div
                    className="absolute right-0 mt-2 w-80 max-h-96 overflow-y-auto"
                    style={{
                      background: T.card,
                      border: `1px solid ${T.border}`,
                      borderRadius: 16,
                      boxShadow: "0 8px 28px rgba(60,50,140,.2)",
                      zIndex: 51,
                    }}
                  >
                    <div className="p-3 border-b" style={{ borderColor: T.border }}>
                      <div className="text-sm font-medium">Notifiche</div>
                      <div className="text-xs" style={{ color: T.textMuted }}>{listaNotifiche.length} {listaNotifiche.length === 1 ? "nuova" : "nuove"}</div>
                    </div>
                    {listaNotifiche.length === 0 ? (
                      <div className="p-6 text-center text-sm" style={{ color: T.textMuted }}>
                        Nessuna nuova notifica
                      </div>
                    ) : (
                      <div className="divide-y" style={{ borderColor: T.border }}>
                        {listaNotifiche.map((n, i) => {
                          const Icona = n.icon;
                          const isPren = n.tipo === "prenotazione";
                          const colore  = isPren ? "#6c5ce7" : "#00b894";
                          const coloreSoft = isPren ? "rgba(108,92,231,0.12)" : "rgba(0,184,148,0.12)";
                          const coloreBordo = isPren ? "rgba(108,92,231,0.3)" : "rgba(0,184,148,0.3)";
                          return (
                            <button
                              key={i}
                              onClick={n.onClick}
                              className="w-full p-3 text-left transition"
                              style={{
                                borderColor: T.border,
                                backgroundColor: T.card,
                                borderLeft: `3px solid ${colore}`,
                              }}
                            >
                              <div className="flex items-start gap-3">
                                <div className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0"
                                  style={{ backgroundColor: coloreSoft, border: `1px solid ${coloreBordo}` }}>
                                  <Icona className="w-4 h-4" style={{ color: colore }} />
                                </div>
                                <div className="flex-1 min-w-0">
                                  <div className="text-sm font-medium">{n.titolo}</div>
                                  <div className="text-xs mt-0.5 truncate" style={{ color: T.textMuted }}>{n.sottotitolo}</div>
                                </div>
                                <div style={{ width: 7, height: 7, borderRadius: "50%", background: colore, flexShrink: 0, marginTop: 4 }} />
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        {/* TAB MENU mobile */}
        <div className="tab-mobile md:hidden border-b overflow-x-auto flex" style={{ backgroundColor: T.card, borderColor: T.border }}>
          {menuItems.map(m => {
            const Icon = m.icon;
            const attivo = sezione === m.id;
            return (
              <button
                key={m.id}
                onClick={() => { if (m.id === "report") { setReportLocked(true); setReportPwdInput(""); setReportPwdError(false); } setSezione(m.id); }}
                className={"flex-shrink-0 flex flex-col items-center gap-1 px-4 py-3 text-xs transition" + (attivo ? " tab-attivo" : "")}
                style={{
                  color: attivo ? T.accent : T.textMuted,
                  borderBottom: attivo ? `2px solid ${T.accent}` : "2px solid transparent",
                }}
              >
                <Icon className="w-4 h-4" />
                {m.label}
              </button>
            );
          })}
          {/* Separatore + Supporto + Esci — in fondo, si raggiunge solo scorrendo */}
          <div className="tab-fine flex-shrink-0 flex items-center px-2" style={{ borderLeft: `1px solid ${T.border}`, marginLeft: 4, gap: 0 }}>
            <a
              href="https://wa.me/393489259863?text=Ciao%2C+ho+bisogno+di+assistenza+con+Prenoty."
              target="_blank"
              rel="noopener noreferrer"
              className="flex flex-col items-center gap-1 px-3 py-3 text-xs"
              style={{ color: "#25D366", textDecoration: "none" }}
              title="Supporto WhatsApp"
            >
              <MessageSquare className="w-4 h-4" />
              Supporto
            </a>
            <button
              onClick={async () => { await supabase.auth.signOut(); window.location.href = "/login"; }}
              className="flex flex-col items-center gap-1 px-3 py-3 text-xs"
              style={{ color: T.textMuted }}
              title="Esci"
            >
              <LogOut className="w-4 h-4" />
              Esci
            </button>
          </div>
        </div>

        <main className={"main-col flex-1 p-4 md:p-8 overflow-y-auto" + ((sezione === "impostazioni" || sezione === "servizi" || sezione === "clienti" || sezione === "staff" || sezione === "recensioni" || sezione === "report" || sezione === "agenda") && tema === "chiaro" ? " imp-bianco" : "")}>
          <h2 className="titolo-col hidden capitalize">{sezione}</h2>
          {/* AGENDA */}
          {sezione === "agenda" && (
            <div className="ag-col">
              <style>{`@media (min-width: 1024px) { .ag-col { max-width: 760px; margin-left: auto; margin-right: auto; } } .imp-bianco { background-color: #f3f3f6; } @media (min-width: 1024px) { .imp-bianco { background-color: #fff; } }`}</style>
              {/* STATS */}
              {/* Animazione pulse per notifiche */}
              <style>{`@keyframes prenoty-glow{0%,100%{box-shadow:0 0 0 0 rgba(108,92,231,0)}50%{box-shadow:0 0 0 8px rgba(108,92,231,0.6)}}`}</style>
              {salone.mostraStatistiche && (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
                {[
                  { lbl: "OGGI",     val: prenOggi.length,  sub: "appuntamenti",        icon: Calendar,   bg: T.accent,   light: false, onClick: null },
                  { lbl: "OGGI",     val: `€${incassoOggi}`,sub: "incasso previsto",    icon: Euro,       bg: "#00b894",  light: false, onClick: () => setBreakdownIncassoAperto(v => !v), espandibile: true },
                  { lbl: "MESE",     val: `€${incassoMese}`,sub: "prenotazioni confermate",icon: TrendingUp, bg: "#e84393", light: false, onClick: null },
                  { lbl: "PAGATO ONLINE", val: `€${pagatiOggi}`, sub: "ricevuto oggi online", icon: CreditCard, bg: filtroCard === "pagati" ? T.accentSoft : T.card, light: true, onClick: () => { setFiltroCard(f => f === "pagati" ? null : "pagati"); setVista("tutti"); } },
                ].map((s, i) => {
                  const Ic = s.icon;
                  return (
                    <div
                      key={i}
                      onClick={s.onClick || undefined}
                      className="p-4"
                      style={{
                        backgroundColor: s.bg,
                        borderRadius: 16,
                        border: s.light ? `1px solid ${filtroCard === "pagati" && i === 3 ? T.accent : s.pulse ? T.accent : tema === "chiaro" ? "#cfc8f7" : T.border}` : "none",
                        boxShadow: s.light ? (tema === "chiaro" ? "0 4px 12px rgba(108,92,231,.14)" : "0 2px 8px rgba(108,92,231,.08)") : i === 2 ? "0 4px 16px rgba(232,67,147,0.28)" : "0 4px 16px rgba(108,92,231,0.25)",
                        cursor: s.onClick ? "pointer" : "default",
                        animation: s.pulse ? "prenoty-glow 1.4s ease-in-out infinite" : "none",
                        transition: "background 0.2s",
                      }}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div style={{ width: 32, height: 32, borderRadius: 14, background: s.light ? T.accentSoft : "rgba(255,255,255,0.2)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                          <Ic className="w-4 h-4" style={{ color: s.light ? T.accent : "#fff" }} />
                        </div>
                        <span className="text-xs tracking-widest flex items-center gap-1.5" style={{ color: s.light ? T.textMuted : "rgba(255,255,255,0.7)", letterSpacing: "0.12em", textAlign: "right" }}>
                          {s.lbl}
                          {s.espandibile && (
                            <span style={{ width: 16, height: 16, borderRadius: "50%", background: "rgba(255,255,255,0.25)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, transition: "transform 0.2s", transform: breakdownIncassoAperto ? "rotate(180deg)" : "none" }}>
                              <ChevronDown className="w-2.5 h-2.5" style={{ color: "#fff", strokeWidth: 3 }} />
                            </span>
                          )}
                        </span>
                      </div>
                      <div className="text-2xl md:text-3xl font-semibold" style={{ color: s.light ? T.text : "#fff" }}>{s.val}</div>
                      <div className="text-xs mt-1" style={{ color: s.light ? T.textMuted : "rgba(255,255,255,0.75)" }}>{i === 3 ? (filtroCard === "pagati" ? "▸ filtro attivo — clicca per togliere" : "ricevuto oggi online") : s.sub}</div>
                    </div>
                  );
                })}
              </div>
              )}

              {/* Pannello dettaglio incasso previsto per metodo di pagamento */}
              {salone.mostraStatistiche && breakdownIncassoAperto && (
                <div className="mb-6 p-5" style={{ backgroundColor: T.card, border: `1px solid ${T.border}`, borderRadius: 14 }}>
                  <div className="text-xs tracking-widest mb-4" style={{ color: T.textMuted, letterSpacing: "0.12em" }}>INCASSO PREVISTO OGGI · PER METODO DI PAGAMENTO</div>

                  <div className="flex items-center gap-3 py-3" style={{ borderBottom: `1px solid ${T.border}` }}>
                    <div style={{ width: 34, height: 34, borderRadius: 9, background: "#eafaf1", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                      <Home className="w-4 h-4" style={{ color: "#00b894" }} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold" style={{ color: T.text }}>In salone</div>
                      <div className="text-xs" style={{ color: T.textMuted }}>{prenOggiSalone.length} {prenOggiSalone.length === 1 ? "cliente" : "clienti"}</div>
                    </div>
                    <div className="text-sm font-bold" style={{ color: T.text }}>€{incassoOggiSalone}</div>
                  </div>

                  <div className="flex items-center gap-3 py-3" style={{ borderBottom: `1px solid ${T.border}` }}>
                    <div style={{ width: 34, height: 34, borderRadius: 9, background: "#fff8e1", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                      <FileText className="w-4 h-4" style={{ color: "#d97706" }} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold flex items-center gap-2 flex-wrap" style={{ color: T.text }}>
                        Bonifico bancario
                        {incassoOggiBonifico > 0 && (
                          incassoOggiBonificoConfermato === incassoOggiBonifico ? (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ background: "#eafaf1", color: "#00b894" }}>CONFERMATO</span>
                          ) : (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ background: "#fff3cd", color: "#8a6100" }}>IN ATTESA</span>
                          )
                        )}
                      </div>
                      <div className="text-xs" style={{ color: T.textMuted }}>{prenOggiBonifico.length} {prenOggiBonifico.length === 1 ? "cliente" : "clienti"}</div>
                    </div>
                    <div className="text-sm font-bold" style={{ color: T.text }}>€{incassoOggiBonifico}</div>
                  </div>

                  <div className="flex items-center gap-3 py-3">
                    <div style={{ width: 34, height: 34, borderRadius: 9, background: "#f0eeff", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                      <CreditCard className="w-4 h-4" style={{ color: T.accent }} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold" style={{ color: T.text }}>Online (Stripe)</div>
                      <div className="text-xs" style={{ color: T.textMuted }}>{prenOggiOnline.length} {prenOggiOnline.length === 1 ? "cliente" : "clienti"}</div>
                    </div>
                    <div className="text-sm font-bold" style={{ color: T.text }}>€{incassoOggiOnline}</div>
                  </div>

                  <div className="flex items-center justify-between pt-3 mt-1" style={{ borderTop: `1px solid ${T.border}` }}>
                    <span className="text-xs font-semibold" style={{ color: T.textMuted }}>Totale incasso previsto</span>
                    <span className="text-base font-bold" style={{ color: "#00b894" }}>€{incassoOggi}</span>
                  </div>
                </div>
              )}

              {/* Banner filtro pagati attivo */}
              {/* Banner periodo di prova in scadenza */}
              {!salone.abbonamentoAttivo && !salone.pianoSpeciale && giorniProvaRimasti !== null && giorniProvaRimasti > 0 && giorniProvaRimasti <= 7 && (
                <div className="flex items-center justify-between mb-3 px-4 py-3 text-sm" style={{
                  backgroundColor: giorniProvaRimasti <= 3 ? "#fff3e0" : "#fffde7",
                  border: `1px solid ${giorniProvaRimasti <= 3 ? "#e67e22" : "#f39c12"}`,
                  borderRadius: 10,
                  color: giorniProvaRimasti <= 3 ? "#e67e22" : "#f39c12"
                }}>
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                    <span>
                      {giorniProvaRimasti === 1
                        ? "⚠️ Ultimo giorno di prova! Acquista Prenoty per continuare ad usarlo."
                        : `⏳ Il tuo periodo di prova scade tra ${giorniProvaRimasti} giorni.`}
                    </span>
                  </div>
                  <button
                    onClick={() => setSezione("impostazioni")}
                    className="ml-3 text-xs font-semibold underline flex-shrink-0"
                  >
                    Acquista ora
                  </button>
                </div>
              )}

              {/* Banner Stripe success / cancel */}
              {bannerStripe === "success" && (
                <div className="flex items-center justify-between mb-3 px-4 py-3 text-sm" style={{ backgroundColor: "#e6faf6", border: "1px solid #00b894", borderRadius: 10, color: "#00b894" }}>
                  <div className="flex items-center gap-2">
                    <CheckCircle className="w-4 h-4" /> 🎉 Pagamento completato! Benvenuto in Prenoty.
                  </div>
                  <button onClick={() => setBannerStripe(null)} className="text-xs opacity-60">✕</button>
                </div>
              )}
              {bannerStripe === "cancel" && (
                <div className="flex items-center justify-between mb-3 px-4 py-3 text-sm" style={{ backgroundColor: "#fdecea", border: "1px solid #c0392b", borderRadius: 10, color: "#c0392b" }}>
                  <div className="flex items-center gap-2">
                    ⚠️ Pagamento annullato. Puoi riprovare da Impostazioni → Piano Prenoty.
                  </div>
                  <button onClick={() => setBannerStripe(null)} className="text-xs opacity-60">✕</button>
                </div>
              )}

              {filtroCard === "pagati" && (
                <div className="flex items-center justify-between mb-3 px-4 py-2.5 text-sm" style={{ backgroundColor: T.accentSoft, border: `1px solid ${T.accent}`, borderRadius: 10 }}>
                  <div className="flex items-center gap-2" style={{ color: T.accent }}>
                    <CreditCard className="w-4 h-4" /> Stai vedendo solo chi ha pagato online
                  </div>
                  <button onClick={() => setFiltroCard(null)} className="text-xs" style={{ color: T.accent }}>✕ Rimuovi filtro</button>
                </div>
              )}

              {/* FILTRI */}
              <div className="flex flex-col md:flex-row gap-3 mb-5">
                <div className="flex gap-1 p-1" style={{ backgroundColor: T.card, border: `1px solid ${T.border}`, borderRadius: 8 }}>
                  {["oggi", "settimana", "tutti"].map(v => (
                    <button
                      key={v}
                      onClick={() => { setVista(v); setFiltroCard(null); setSaltaData(""); }}
                      className="px-4 py-2 text-xs tracking-widest transition"
                      style={{
                        backgroundColor: vista === v && !saltaData ? T.dark : "transparent",
                        color: vista === v && !saltaData ? T.bg : T.textSoft,
                        letterSpacing: "0.15em",
                        borderRadius: 6,
                      }}
                    >
                      {v.toUpperCase()}
                    </button>
                  ))}
                  <div className="relative flex items-center" style={{ marginLeft: 4 }}>
                    <input
                      type="date"
                      value={saltaData}
                      onChange={e => { setSaltaData(e.target.value); setFiltroCard(null); }}
                      className="px-3 py-2 text-xs outline-none"
                      style={{
                        backgroundColor: saltaData ? T.dark : "transparent",
                        color: saltaData ? T.bg : T.textSoft,
                        border: "none",
                        borderRadius: 6,
                        cursor: "pointer",
                        width: saltaData ? 130 : 32,
                        transition: "width 0.2s",
                      }}
                      title="Salta a una data"
                    />
                    {!saltaData && (
                      <Calendar className="w-4 h-4 pointer-events-none" style={{ color: T.textSoft, position: "absolute", left: 8 }} />
                    )}
                  </div>
                </div>
                <div className="flex-1 relative">
                  <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2" style={{ color: T.textMuted }} />
                  <input
                    type="text"
                    placeholder="Cerca cliente o servizio..."
                    value={filtro}
                    onChange={(e) => setFiltro(e.target.value)}
                    className="w-full pl-11 pr-4 py-3 outline-none"
                    style={{ backgroundColor: T.card, border: `1px solid ${T.border}`, borderRadius: 8, color: T.text, fontSize: 16 }}
                  />
                </div>
                {/* PULSANTE APPUNTAMENTO MANUALE */}
                <button
                  onClick={() => apriModalApp()}
                  className="flex items-center justify-center gap-2 px-5 py-3 text-sm font-bold whitespace-nowrap"
                  style={{ backgroundColor: T.accent, color: "#fff", borderRadius: 8, letterSpacing: "0.04em" }}
                >
                  <Plus className="w-4 h-4" /> Appuntamento
                </button>
              </div>

              {/* LISTA PRENOTAZIONI */}
              <div style={{ backgroundColor: T.card, border: `1px solid ${T.border}`, borderRadius: 16, boxShadow: "0 2px 8px rgba(108,92,231,.08)", overflow: "hidden" }}>
                <div className="px-5 py-3 border-b" style={{ borderColor: T.border }}>
                  <h3 className="text-sm tracking-widest" style={{ color: T.textSoft, letterSpacing: "0.15em" }}>
                    PRENOTAZIONI ({visibili.length})
                  </h3>
                </div>

                {visibili.length === 0 ? (
                  <div className="py-16 text-center" style={{ color: T.textMuted }}>
                    <Calendar className="w-12 h-12 mx-auto mb-3 opacity-30" />
                    <p>Nessuna prenotazione</p>
                  </div>
                ) : (
                  <div>
                    {(() => {
                      const PALETTE = [
                        { bg: "#CECBF6", text: "#3C3489", bar: "#7F77DD" },
                        { bg: "#9FE1CB", text: "#085041", bar: "#1D9E75" },
                        { bg: "#F5C4B3", text: "#712B13", bar: "#D85A30" },
                        { bg: "#B5D4F4", text: "#0C447C", bar: "#378ADD" },
                        { bg: "#FAC775", text: "#633806", bar: "#BA7517" },
                        { bg: "#F4C0D1", text: "#72243E", bar: "#D4537E" },
                        { bg: "#C0DD97", text: "#27500A", bar: "#639922" },
                        { bg: "#FDE8C8", text: "#7A3B0E", bar: "#E8820C" },
                        { bg: "#C8EEF7", text: "#0A4A5E", bar: "#1A9BC0" },
                        { bg: "#E8D5F5", text: "#4A1570", bar: "#9B40D4" },
                        { bg: "#D5F0D5", text: "#1A4A1A", bar: "#3A9E3A" },
                        { bg: "#F7D5D5", text: "#6E1515", bar: "#C93030" },
                        { bg: "#D5EEE8", text: "#0E4035", bar: "#1E8C70" },
                        { bg: "#F5EAC8", text: "#5E3D08", bar: "#C48A10" },
                        { bg: "#D8D5F7", text: "#2A2070", bar: "#5548CC" },
                        { bg: "#F7E8D5", text: "#6E3A10", bar: "#CC7020" },
                        { bg: "#C8F0E8", text: "#0A4535", bar: "#15967A" },
                        { bg: "#F0D5EA", text: "#5E1045", bar: "#B82088" },
                        { bg: "#D5EAF0", text: "#0E3A4A", bar: "#1A7A9E" },
                        { bg: "#EEF5D5", text: "#354A0A", bar: "#6E9E15" },
                      ];
                      // Assegna colori in ordine di prima apparizione per giorno — garantisce unicità
                      const mappaColori = {};
                      let contatoreColori = 0;
                      for (const p of visibiliEspansi) {
                        const chiave = p.cliente + "|" + p.data;
                        if (!(chiave in mappaColori)) {
                          mappaColori[chiave] = PALETTE[contatoreColori % PALETTE.length];
                          contatoreColori++;
                        }
                      }
                      const coloreCliente = (nome, data) => mappaColori[nome + "|" + data] || PALETTE[0];
                      return visibiliEspansi.map((p, idx) => {
                        const mostraData = idx === 0 || visibiliEspansi[idx - 1].data !== p.data;
                        const s = staffDi(p.staffId);
                        const orig = p._prenOrig;
                        const isLast = p._subIdx === p._subCount - 1;
                        const col = coloreCliente(p.cliente, p.data);
                        return (
                          <div key={`${orig.id}-${p._subIdx}`}>
                            {mostraData && (
                              <div className="px-5 py-2 border-b text-xs tracking-widest" style={{ backgroundColor: T.bg, borderColor: T.border, color: T.textMuted, letterSpacing: "0.15em" }}>
                                {fmtData(p.data).toUpperCase()}
                              </div>
                            )}
                            <button
                              onClick={() => { setDettaglio(orig); segnaLetta(orig.id); }}
                              className="w-full px-5 py-4 border-b transition flex items-center gap-4 text-left hover:opacity-90"
                              style={{ borderColor: T.border }}
                            >
                              <div className="text-center min-w-[55px]">
                                <div className="text-lg md:text-xl">{p.ora}</div>
                                <div className="text-xs" style={{ color: T.textMuted }}>{p.durata}m</div>
                              </div>

                              <div className="w-0.5 self-stretch" style={{ backgroundColor: col.bar, borderRadius: 0 }} />

                              <div className="flex-1 min-w-0 flex flex-col md:flex-row md:items-center gap-1 md:gap-2 md:flex-wrap">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-xs px-2 py-0.5 rounded-full flex-shrink-0 font-medium" style={{ backgroundColor: col.bg, color: col.text, letterSpacing: "0.04em" }}>
                                    {p.cliente}
                                  </span>
                                  {p.nuovo && (
                                    <span className="text-[10px] px-2 py-0.5 rounded-full text-white tracking-widest flex-shrink-0" style={{ backgroundColor: T.accent, letterSpacing: "0.1em" }}>
                                      NUOVO
                                    </span>
                                  )}
                                </div>
                                <span className="text-sm truncate" style={{ color: T.textSoft }}>
                                  {p.servizio}{s ? <span style={{ color: T.textMuted }}> · {s.nome.split(" ")[0]}</span> : null}
                                </span>
                              </div>

                              <div className="text-right flex-shrink-0">
                                <div className="text-lg font-semibold" style={{ color: col.bar }}>€{p.prezzo}</div>
                                {isLast && (
                                  <div className="text-xs flex items-center gap-1 justify-end mt-0.5">
                                    {orig.pagamento === "pagato" || orig.metodoPagamento === "carta" ? (
                                      <><CheckCircle className="w-3 h-3" style={{ color: "#00b894" }} /><span style={{ color: "#00b894" }}>Pagato</span></>
                                    ) : orig.metodoPagamento === "bonifico" ? (
                                      orig.bonificoConfermato ? (
                                        <><CheckCircle className="w-3 h-3" style={{ color: "#00b894" }} /><span style={{ color: "#00b894" }}>Bonifico ricevuto</span></>
                                      ) : (
                                        <span style={{ color: "#d97706" }}>Bonifico in attesa</span>
                                      )
                                    ) : (
                                      <span style={{ color: T.textMuted }}>In salone</span>
                                    )}
                                  </div>
                                )}
                              </div>
                            </button>
                          </div>
                        );
                      });
                    })()}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* CLIENTI */}
          {sezione === "clienti" && (
            <div className="cli-col">
              <style>{`@media (min-width: 1024px) { .cli-col { max-width: 760px; margin-left: auto; margin-right: auto; } } .imp-bianco { background-color: #f3f3f6; } @media (min-width: 1024px) { .imp-bianco { background-color: #fff; } }`}</style>
              <div className="flex flex-col gap-3 mb-5">
                <div className="text-sm tracking-widest" style={{ color: T.textSoft, letterSpacing: "0.15em" }}>
                  {clienti.length} CLIENTI IN ANAGRAFICA
                </div>
                {/* Riga 1 su mobile: cerca — su desktop: cerca + ordina + nuovo */}
                <div className="flex items-center gap-2">
                  <div className="relative flex-1 md:min-w-0 md:max-w-64">
                    <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: T.textMuted }} />
                    <input
                      type="text"
                      placeholder="Cerca cliente..."
                      value={cercaCliente}
                      onChange={(e) => setCercaCliente(e.target.value)}
                      className="w-full pl-10 pr-3 py-2.5 outline-none"
                      style={{ backgroundColor: T.card, border: `1px solid ${T.border}`, borderRadius: 8, color: T.text, fontSize: 16 }}
                    />
                  </div>
                  <div className="hidden md:flex items-center gap-2 flex-1">
                    <span className="text-xs whitespace-nowrap" style={{ color: T.textMuted }}>Ordina per</span>
                    <div className="flex rounded-lg overflow-hidden border" style={{ borderColor: T.border }}>
                      <button onClick={() => setOrdinaClienti("az")} className="px-3 py-2 text-xs tracking-widest transition" style={{ background: ordinaClienti === "az" ? T.accent : T.card, color: ordinaClienti === "az" ? "#fff" : T.textMuted, letterSpacing: "0.1em", border: "none" }}>A→Z</button>
                      <button onClick={() => setOrdinaClienti("visite")} className="px-3 py-2 text-xs tracking-widest transition" style={{ background: ordinaClienti === "visite" ? T.accent : T.card, color: ordinaClienti === "visite" ? "#fff" : T.textMuted, letterSpacing: "0.1em", border: "none" }}>VISITE</button>
                    </div>
                    <div className="ml-auto flex items-center gap-2">
                      <button
                        onClick={esportaClienti}
                        className="flex items-center gap-2 px-3 py-2.5 text-xs tracking-widest whitespace-nowrap"
                        style={{ backgroundColor: T.card, color: T.accent, border: `1px solid ${T.border}`, letterSpacing: "0.1em", borderRadius: 8 }}
                      >
                        <Download className="w-4 h-4" /> ESPORTA
                      </button>
                      <button
                        onClick={() => { setModalImportaClienti(true); setImportAnteprima(null); }}
                        className="flex items-center gap-2 px-3 py-2.5 text-xs tracking-widest whitespace-nowrap"
                        style={{ backgroundColor: T.card, color: T.accent, border: `1px solid ${T.border}`, letterSpacing: "0.1em", borderRadius: 8 }}
                      >
                        <Upload className="w-4 h-4" /> IMPORTA
                      </button>
                      <button
                        onClick={() => setModalNuovoCliente(true)}
                        className="flex items-center gap-2 px-4 py-2.5 text-xs tracking-widest whitespace-nowrap"
                        style={{ backgroundColor: "#6c5ce7", color: "#fff", letterSpacing: "0.15em", borderRadius: 8 }}
                      >
                        <Plus className="w-4 h-4" /> NUOVO
                      </button>
                    </div>
                  </div>
                </div>
                {/* Riga 2 solo su mobile: ordina + nuovo */}
                <div className="flex items-center gap-2 md:hidden">
                  <span className="text-xs whitespace-nowrap" style={{ color: T.textMuted }}>Ordina per</span>
                  <div className="flex rounded-lg overflow-hidden border" style={{ borderColor: T.border }}>
                    <button onClick={() => setOrdinaClienti("az")} className="px-3 py-2 text-xs tracking-widest transition" style={{ background: ordinaClienti === "az" ? T.accent : T.card, color: ordinaClienti === "az" ? "#fff" : T.textMuted, letterSpacing: "0.1em", border: "none" }}>A→Z</button>
                    <button onClick={() => setOrdinaClienti("visite")} className="px-3 py-2 text-xs tracking-widest transition" style={{ background: ordinaClienti === "visite" ? T.accent : T.card, color: ordinaClienti === "visite" ? "#fff" : T.textMuted, letterSpacing: "0.1em", border: "none" }}>VISITE</button>
                  </div>
                  <button
                    onClick={() => setModalNuovoCliente(true)}
                    className="flex items-center gap-2 px-4 py-2.5 text-xs tracking-widest whitespace-nowrap ml-auto"
                    style={{ backgroundColor: "#6c5ce7", color: "#fff", letterSpacing: "0.15em", borderRadius: 8 }}
                  >
                    <Plus className="w-4 h-4" /> NUOVO
                  </button>
                </div>
                {/* Riga 3 solo su mobile: esporta + importa */}
                <div className="flex items-center gap-2 md:hidden">
                  <button
                    onClick={esportaClienti}
                    className="flex items-center gap-2 px-3 py-2.5 text-xs tracking-widest whitespace-nowrap flex-1 justify-center"
                    style={{ backgroundColor: T.card, color: T.accent, border: `1px solid ${T.border}`, letterSpacing: "0.1em", borderRadius: 8 }}
                  >
                    <Download className="w-4 h-4" /> ESPORTA
                  </button>
                  <button
                    onClick={() => { setModalImportaClienti(true); setImportAnteprima(null); }}
                    className="flex items-center gap-2 px-3 py-2.5 text-xs tracking-widest whitespace-nowrap flex-1 justify-center"
                    style={{ backgroundColor: T.card, color: T.accent, border: `1px solid ${T.border}`, letterSpacing: "0.1em", borderRadius: 8 }}
                  >
                    <Upload className="w-4 h-4" /> IMPORTA
                  </button>
                </div>
              </div>

              {/* RIQUADRO COMPLEANNI IN ARRIVO (entro 7 giorni) */}
              {(() => {
                const inArrivo = clienti
                  .map(c => ({ c, comp: infoCompleanno(c.dataNascita) }))
                  .filter(x => x.comp);
                if (inArrivo.length === 0) return null;
                return (
                  <div className="rounded-2xl p-4 mb-5" style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 16, boxShadow: "0 2px 8px rgba(108,92,231,.08)" }}>
                    <div className="flex items-center justify-between mb-3">
                      <div className="text-xs font-bold tracking-widest flex items-center gap-2" style={{ color: T.text, letterSpacing: "0.12em" }}>
                        <Gift className="w-4 h-4" style={{ color: T.accent }} /> COMPLEANNI IN ARRIVO
                      </div>
                      <span className="text-xs font-bold px-3 py-1 rounded-full" style={{ background: "#fff3cd", color: "#856404" }}>{inArrivo.length}</span>
                    </div>
                    <div className="space-y-2">
                      {inArrivo.map(({ c, comp }) => (
                        <div key={c.id} onClick={() => apriDettaglioCliente(c)}
                          className="flex items-center gap-3 p-3 rounded-xl cursor-pointer transition hover:opacity-80"
                          style={{ background: T.bg }}>
                          <div className="w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold flex-shrink-0" style={{ backgroundColor: T.accentSoft, color: T.accent }}>
                            {c.nome.split(" ").map(n => n[0]).join("").slice(0,2)}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="font-medium text-sm truncate" style={{ color: T.text }}>{c.nome}</div>
                            <div className="text-xs font-semibold" style={{ color: "#856404" }}>
                              {comp === "oggi" ? "🎉 Compie gli anni oggi!" : `Compleanno ${comp}`}
                            </div>
                          </div>
                          <span className="text-[10px] font-bold px-2.5 py-1 rounded-full flex-shrink-0" style={comp === "oggi" ? { background: "#5de279", color: "#13112a" } : { background: "#fff3cd", color: "#856404" }}>
                            {comp === "oggi" ? "OGGI" : comp.toUpperCase()}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              <div className="border divide-y" style={{ backgroundColor: T.card, borderColor: T.border, borderRadius: 16, overflow: "hidden", boxShadow: "0 2px 8px rgba(108,92,231,.08)" }}>
                {(() => {
                  const q = cercaCliente.trim().toLowerCase();
                  const clientiFiltrati = (q
                    ? clienti.filter(c =>
                        (c.nome || "").toLowerCase().includes(q) ||
                        (c.tel || "").includes(q) ||
                        (c.email || "").toLowerCase().includes(q)
                      )
                    : [...clienti]
                  ).sort((a, b) => ordinaClienti === "visite"
                    ? b.visite - a.visite
                    : a.nome.localeCompare(b.nome, "it")
                  );
                  if (clientiFiltrati.length === 0) {
                    return (
                      <div className="p-12 text-center" style={{ color: T.textMuted }}>
                        <Users className="w-8 h-8 mx-auto mb-2" />
                        <div>{q ? "Nessun cliente trovato." : "Nessun cliente in anagrafica."}</div>
                        {!q && (
                          <button
                            onClick={() => setModalNuovoCliente(true)}
                            className="mt-3 px-4 py-2 text-xs tracking-widest"
                            style={{ backgroundColor: T.accent, color: "#fff", letterSpacing: "0.15em" }}
                          >
                            <Plus className="w-3 h-3 inline mr-1" /> AGGIUNGI IL PRIMO
                          </button>
                        )}
                      </div>
                    );
                  }
                  return clientiFiltrati.map((c, idx) => {
                  const comp = infoCompleanno(c.dataNascita);
                  const isTop = ordinaClienti === "visite" && idx === 0 && c.visite > 0;
                  return (
                  <div key={c.id} className="p-5 flex items-center gap-4 cursor-pointer transition hover:opacity-80" style={{ borderColor: T.border }} onClick={() => apriDettaglioCliente(c)}>
                    <div className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 text-sm font-bold" style={{ backgroundColor: T.accentSoft, color: T.accent }}>
                      {c.nome.split(" ").map(n => n[0]).join("").slice(0,2)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-medium">{c.nome}</span>
                        {isTop && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full font-semibold" style={{ background: T.accentSoft, color: T.accent }}>★ Top cliente</span>
                        )}
                        {comp && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full font-semibold inline-flex items-center gap-1" style={{ background: "#fff3cd", color: "#856404" }}>
                            <Gift className="w-3 h-3" /> Compleanno {comp}
                          </span>
                        )}
                        {c.fedelta >= 10 && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full tracking-widest flex items-center gap-1" style={{ backgroundColor: T.accentSoft, color: T.accent, letterSpacing: "0.1em" }}>
                            <Star className="w-2.5 h-2.5 fill-current" /> VIP
                          </span>
                        )}
                      </div>
                      <div className="text-sm flex items-center gap-3 mt-1 flex-wrap" style={{ color: T.textSoft }}>
                        <span className="flex items-center gap-1"><Phone className="w-3 h-3" />{c.tel}</span>
                        {c.email && <span className="flex items-center gap-1"><Mail className="w-3 h-3" />{c.email}</span>}
                      </div>
                      {c.note && (
                        <div className="text-xs mt-1 italic" style={{ color: T.textMuted }}>{c.note}</div>
                      )}
                    </div>
                    <div className="text-right flex-shrink-0 hidden md:block">
                      <div className="text-sm">{c.visite} visite</div>
                      <div className="text-xs" style={{ color: T.accent }}>€{c.totaleSpeso} totale</div>
                      <div className="text-xs" style={{ color: T.textMuted }}>{c.ultimaVisita ? `Ultima: ${fmtData(c.ultimaVisita)}` : "Mai venuto"}</div>
                    </div>
                    <div className="flex-shrink-0 text-lg" style={{ color: T.textMuted }}>›</div>
                  </div>
                  );
                });
                })()}
              </div>
            </div>
          )}

          {/* PANNELLO DETTAGLIO CLIENTE — fullscreen mobile, sidebar desktop */}
          {clienteDettaglio && (
            <div className="fixed inset-0 z-50" style={{ background: "rgba(0,0,0,0.45)" }}>
              {/* Overlay cliccabile solo su desktop */}
              <div className="absolute inset-0 hidden md:block" onClick={() => setClienteDettaglio(null)} />
              {/* Pannello: fullscreen su mobile, sidebar a destra su desktop */}
              <div className="absolute inset-0 md:inset-auto md:right-0 md:top-0 md:h-full md:w-96 flex flex-col" style={{ background: T.card, overflowX: "hidden", overflowY: "auto", WebkitOverflowScrolling: "touch", overscrollBehavior: "contain", touchAction: "pan-y" }}>

                {/* Header fisso */}
                <div className="flex-shrink-0 flex items-center gap-3 px-4 py-4 border-b" style={{ borderColor: T.border, paddingTop: "max(16px, env(safe-area-inset-top))" }}>
                  <button onClick={() => setClienteDettaglio(null)} className="p-2 rounded-full flex-shrink-0" style={{ color: T.textMuted, background: T.bg }}>
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <div className="w-10 h-10 rounded-full flex items-center justify-center font-bold flex-shrink-0" style={{ backgroundColor: T.accentSoft, color: T.accent }}>
                    {clienteDettaglio.nome.split(" ").map(n => n[0]).join("").slice(0,2)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold">{clienteDettaglio.nome}</div>
                    {infoCompleanno(clienteDettaglio.dataNascita) && (
                      <div className="text-xs font-medium inline-flex items-center gap-1" style={{ color: "#856404" }}><Gift className="w-3 h-3" /> Compleanno {infoCompleanno(clienteDettaglio.dataNascita)}</div>
                    )}
                  </div>
                </div>

                {/* Contenuto scrollabile */}
                <div className="flex-1 overflow-y-auto" style={{ overflowX: "hidden", WebkitOverflowScrolling: "touch", overscrollBehavior: "contain", touchAction: "pan-y" }}>

                  {/* Statistiche */}
                  <div className="grid grid-cols-3 gap-2 p-4 border-b" style={{ borderColor: T.border }}>
                    {[
                      { val: clienteDettaglio.visite, lbl: "Visite", color: T.text },
                      { val: `€${clienteDettaglio.totaleSpeso}`, lbl: "Totale", color: T.accent },
                      { val: clienteDettaglio.fedelta, lbl: "Fedeltà", color: T.text },
                    ].map((s, i) => (
                      <div key={i} className="text-center py-3 px-2 rounded-xl" style={{ background: T.bg }}>
                        <div className="text-lg font-bold" style={{ color: s.color }}>{s.val}</div>
                        <div className="text-xs mt-0.5" style={{ color: T.textMuted }}>{s.lbl}</div>
                      </div>
                    ))}
                  </div>

                  {/* Contatto — modificabile */}
                  <div className="px-4 pt-4 pb-2 border-b" style={{ borderColor: T.border }}>
                    <div className="text-xs tracking-widest mb-3" style={{ color: T.textMuted, letterSpacing: "0.15em" }}>CONTATTO</div>
                    <div className="space-y-2">
                      <div className="flex items-center gap-3 p-3 rounded-lg" style={{ background: T.bg }}>
                        <Phone className="w-4 h-4 flex-shrink-0" style={{ color: T.accent }} />
                        <input
                          type="tel"
                          value={editTel}
                          onChange={e => setEditTel(e.target.value)}
                          className="flex-1 bg-transparent outline-none text-sm"
                          style={{ color: T.text, fontFamily: "inherit", fontSize: 16 }}
                          placeholder="Numero di telefono"
                        />
                      </div>
                      <div className="flex items-center gap-3 p-3 rounded-lg" style={{ background: T.bg }}>
                        <Mail className="w-4 h-4 flex-shrink-0" style={{ color: T.accent }} />
                        <input
                          type="email"
                          value={editEmail}
                          onChange={e => setEditEmail(e.target.value)}
                          className="flex-1 bg-transparent outline-none text-sm"
                          style={{ color: T.text, fontFamily: "inherit", fontSize: 16 }}
                          placeholder="Email (opzionale)"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Storico visite */}
                  <div className="px-4 pt-4 pb-2 border-b" style={{ borderColor: T.border }}>
                    <div className="text-xs tracking-widest mb-3 flex items-center justify-between" style={{ color: T.textMuted, letterSpacing: "0.15em" }}>
                      <span>STORICO VISITE</span>
                      {clienteDettaglio.storico?.length > 0 && (
                        <span className="font-bold" style={{ color: T.accent }}>{clienteDettaglio.storico.length} {clienteDettaglio.storico.length === 1 ? "visita" : "visite"}</span>
                      )}
                    </div>
                    {(!clienteDettaglio.storico || clienteDettaglio.storico.length === 0) ? (
                      <div className="text-sm text-center py-6" style={{ color: T.textMuted }}>Nessuna visita registrata</div>
                    ) : (
                      <div className="space-y-2 pb-2">
                        {clienteDettaglio.storico.map((v, i) => {
                          const dv = new Date(v.data + "T00:00:00");
                          const ds = dv.toLocaleDateString("it-IT", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
                          return (
                            <div key={i} className="flex items-center justify-between p-3 rounded-xl" style={{ background: T.bg }}>
                              <div className="min-w-0">
                                <div className="text-sm font-medium" style={{ color: T.text }}>{ds}{v.ora ? ` · ${v.ora}` : ""}</div>
                                <div className="text-xs mt-0.5 truncate" style={{ color: T.textMuted }}>{v.servizio}</div>
                              </div>
                              {v.prezzo > 0 && <div className="text-sm font-semibold ml-3 flex-shrink-0" style={{ color: T.accent }}>€{v.prezzo}</div>}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Data di nascita */}
                  <div className="px-4 pt-4 pb-2 border-b" style={{ borderColor: T.border }}>
                    <div className="text-xs tracking-widest mb-3" style={{ color: T.textMuted, letterSpacing: "0.15em" }}>DATA DI NASCITA</div>
                    <input
                      type="date"
                      value={editNascita}
                      onChange={e => setEditNascita(e.target.value)}
                      className="w-full p-3 rounded-lg text-sm border outline-none"
                      style={{ background: T.bg, color: T.text, borderColor: T.border, fontFamily: "inherit", fontSize: 16 }}
                    />
                    {editNascita && (
                      <div className="text-xs mt-2" style={{ color: T.textMuted }}>
                        {new Date(editNascita + "T00:00:00").toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" })}
                      </div>
                    )}
                  </div>

                  {/* Note */}
                  <div className="px-4 pt-4 pb-2 border-b" style={{ borderColor: T.border }}>
                    <div className="text-xs tracking-widest mb-3" style={{ color: T.textMuted, letterSpacing: "0.15em" }}>NOTE</div>
                    <textarea
                      value={editNote}
                      onChange={e => setEditNote(e.target.value)}
                      rows={4}
                      placeholder="Preferenze, allergie, stile preferito..."
                      className="w-full p-3 rounded-lg text-sm border outline-none resize-none"
                      style={{ background: T.bg, color: T.text, borderColor: T.border, fontFamily: "inherit", fontSize: 16 }}
                    />
                  </div>

                  {/* Azioni */}
                  <div className="p-4 flex flex-col gap-3" style={{ paddingBottom: "max(16px, env(safe-area-inset-bottom))" }}>
                    {erroreCliente && (
                      <div className="text-xs p-3 rounded-xl" style={{ background: "#fee2e2", color: "#b91c1c" }}>
                        {erroreCliente}
                      </div>
                    )}
                    {/* Crea appuntamento per questo cliente */}
                    <button
                      onClick={() => apriModalApp(clienteDettaglio)}
                      className="text-sm font-semibold tracking-widest flex items-center justify-center gap-2"
                      style={{ ...SALVA_PILLOLA, display: "flex", margin: "0 auto", background: T.accentSoft, color: T.accent, letterSpacing: "0.06em" }}
                    >
                      <Plus className="w-4 h-4" /> CREA APPUNTAMENTO
                    </button>
                    <button
                      onClick={salvaDettaglioCliente}
                      disabled={salvandoCliente}
                      className="text-sm font-semibold tracking-widest transition-all"
                      style={{ ...SALVA_PILLOLA, margin: "0 auto", background: salvatoOk ? "#5de279" : T.accent, color: salvatoOk ? "#13112a" : "#fff", letterSpacing: "0.1em", opacity: salvandoCliente ? 0.7 : 1 }}
                    >
                      {salvandoCliente ? "SALVO..." : salvatoOk ? "✓ SALVATO" : "SALVA MODIFICHE"}
                    </button>
                    <button
                      onClick={() => { setClienteDettaglio(null); setConfermaEliminaCliente(clienteDettaglio.id); }}
                      className="text-sm"
                      style={{ ...SALVA_PILLOLA, margin: "0 auto", background: "transparent", color: T.danger, border: `1px solid ${T.danger}` }}
                    >
                      Elimina cliente
                    </button>
                  </div>

                </div>
              </div>
            </div>
          )}

          {/* SERVIZI */}
          {sezione === "servizi" && (
            <div className="serv-col">
              <style>{`@media (min-width: 1024px) { .serv-col { max-width: 760px; margin-left: auto; margin-right: auto; } } .imp-bianco { background-color: #f3f3f6; } @media (min-width: 1024px) { .imp-bianco { background-color: #fff; } }`}</style>
              <div className="flex items-center justify-between mb-5">
                <div className="text-sm tracking-widest" style={{ color: T.textSoft, letterSpacing: "0.15em" }}>
                  {servizi.length} SERVIZI ATTIVI · TOCCA PER MODIFICARE
                </div>
                <button
                  onClick={nuovoServizio}
                  className="flex items-center gap-2 px-4 py-2 text-xs tracking-widest"
                  style={{ backgroundColor: "#6c5ce7", color: "#fff", letterSpacing: "0.15em", borderRadius: 8 }}
                >
                  <Plus className="w-4 h-4" /> NUOVO
                </button>
              </div>

              <div className="grid md:grid-cols-2 gap-3">
                {servizi.map(s => {
                  const inMod = (campo) => modificaServizio?.id === s.id && modificaServizio?.campo === campo;
                  const menuAperto = menuServizio === s.id;

                  return (
                    <div
                      key={s.id}
                      className="p-5 border"
                      style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, boxShadow: "0 2px 8px rgba(108,92,231,.08)", position: "relative" }}
                      onClick={() => { if (menuAperto) setMenuServizio(null); }}
                    >
                      {/* Header riga: nome + tre puntini */}
                      <div className="flex items-start justify-between gap-2">
                        <div style={{ flex: 1 }}>
                          {/* NOME — clic per modificare */}
                          {inMod("nome") ? (
                            <input
                              autoFocus
                              type="text"
                              value={s.nome}
                              onChange={(e) => aggiornaServizio(s.id, "nome", e.target.value)}
                              onBlur={() => setModificaServizio(null)}
                              onKeyDown={(e) => { if (e.key === "Enter" || e.key === "Escape") setModificaServizio(null); }}
                              style={{
                                fontSize: 18,
                                fontFamily: "inherit",
                                background: "transparent",
                                color: T.text,
                                border: "none",
                                borderBottom: `2px solid ${T.accent}`,
                                outline: "none",
                                width: "100%",
                                padding: "2px 0",
                              }}
                            />
                          ) : (
                            <div
                              onClick={() => setModificaServizio({ id: s.id, campo: "nome" })}
                              className="text-lg cursor-pointer"
                              style={{ borderBottom: `1px dashed ${T.border}` }}
                              title="Tocca per modificare"
                            >
                              {s.nome}
                            </div>
                          )}
                        </div>

                        {/* FRECCE RIORDINO + MENU TRE PUNTINI */}
                        <div style={{ display: "flex", alignItems: "center", gap: 2, flexShrink: 0 }}>
                          <button
                            onClick={(e) => { e.stopPropagation(); spostaPosizione(s.id, "su"); }}
                            disabled={servizi.indexOf(s) === 0}
                            style={{ background: "transparent", border: "none", cursor: servizi.indexOf(s) === 0 ? "default" : "pointer", color: servizi.indexOf(s) === 0 ? T.border : T.textMuted, padding: "2px 4px", lineHeight: 1, borderRadius: 4 }}
                            title="Sposta su"
                          >
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><polyline points="18 15 12 9 6 15"/></svg>
                          </button>
                          <button
                            onClick={(e) => { e.stopPropagation(); spostaPosizione(s.id, "giu"); }}
                            disabled={servizi.indexOf(s) === servizi.length - 1}
                            style={{ background: "transparent", border: "none", cursor: servizi.indexOf(s) === servizi.length - 1 ? "default" : "pointer", color: servizi.indexOf(s) === servizi.length - 1 ? T.border : T.textMuted, padding: "2px 4px", lineHeight: 1, borderRadius: 4 }}
                            title="Sposta giù"
                          >
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><polyline points="6 9 12 15 18 9"/></svg>
                          </button>
                        {/* MENU TRE PUNTINI */}
                        <div style={{ position: "relative", flexShrink: 0 }}>
                          <button
                            onClick={(e) => { e.stopPropagation(); setMenuServizio(menuAperto ? null : s.id); }}
                            className="p-1 rounded"
                            style={{ color: T.textMuted, lineHeight: 1 }}
                            title="Opzioni"
                          >
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                              <circle cx="12" cy="5" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="12" cy="19" r="1.5"/>
                            </svg>
                          </button>
                          {menuAperto && (
                            <div
                              style={{
                                position: "absolute",
                                right: 0,
                                top: "100%",
                                marginTop: 4,
                                background: T.card,
                                border: `1px solid ${T.border}`,
                                borderRadius: 8,
                                boxShadow: "0 4px 16px rgba(0,0,0,0.12)",
                                zIndex: 50,
                                minWidth: 140,
                                overflow: "hidden",
                              }}
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                className="w-full text-left px-4 py-3 text-sm flex items-center gap-2 transition"
                                style={{ color: T.text }}
                                onMouseEnter={(e) => e.currentTarget.style.background = T.accentSoft}
                                onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}
                                onClick={() => { setModificaServizio({ id: s.id, campo: "nome" }); setMenuServizio(null); }}
                              >
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                                Modifica
                              </button>
                              <button
                                className="w-full text-left px-4 py-3 text-sm flex items-center gap-2 transition"
                                style={{ color: T.danger }}
                                onMouseEnter={(e) => e.currentTarget.style.background = T.accentSoft}
                                onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}
                                onClick={() => { eliminaServizio(s.id); setMenuServizio(null); }}
                              >
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/></svg>
                                Elimina
                              </button>
                            </div>
                          )}
                        </div>
                        </div>{/* fine wrapper frecce + menu */}
                      </div>

                      {/* DURATA + PREZZO */}
                      <div className="text-sm flex items-center gap-3 mt-2" style={{ color: T.textSoft }}>
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {inMod("durata") ? (
                            <input
                              autoFocus
                              type="number"
                              min="5"
                              step="5"
                              value={s.durata}
                              onChange={(e) => aggiornaServizio(s.id, "durata", e.target.value)}
                              onBlur={() => setModificaServizio(null)}
                              onKeyDown={(e) => { if (e.key === "Enter" || e.key === "Escape") setModificaServizio(null); }}
                              style={{
                                fontFamily: "inherit",
                                background: "transparent",
                                color: T.text,
                                border: `1px solid ${T.accent}`,
                                outline: "none",
                                width: 60,
                                borderRadius: 8,
                                padding: "2px 6px",
                                fontSize: 14,
                              }}
                            />
                          ) : (
                            <span
                              onClick={() => setModificaServizio({ id: s.id, campo: "durata" })}
                              className="cursor-pointer"
                              style={{ borderBottom: `1px dashed ${T.borderStrong}` }}
                            >
                              {s.durata} min
                            </span>
                          )}
                        </span>

                        {inMod("prezzo") ? (
                          <span style={{ color: T.accent, display: "flex", alignItems: "center", gap: 2 }}>
                            €
                            <input
                              autoFocus
                              type="number"
                              min="0"
                              step="1"
                              value={s.prezzo}
                              onChange={(e) => aggiornaServizio(s.id, "prezzo", e.target.value)}
                              onBlur={() => setModificaServizio(null)}
                              onKeyDown={(e) => { if (e.key === "Enter" || e.key === "Escape") setModificaServizio(null); }}
                              style={{
                                fontFamily: "inherit",
                                background: "transparent",
                                color: T.accent,
                                border: `1px solid ${T.accent}`,
                                outline: "none",
                                width: 70,
                                borderRadius: 8,
                                padding: "2px 6px",
                                fontSize: 14,
                              }}
                            />
                          </span>
                        ) : (
                          <span
                            onClick={() => setModificaServizio({ id: s.id, campo: "prezzo" })}
                            className="cursor-pointer"
                            style={{ color: T.accent, borderBottom: `1px dashed ${T.accent}` }}
                          >
                            €{s.prezzo}
                          </span>
                        )}

                        {inMod("pausa") ? (
                          <span style={{ display: "inline-flex", alignItems: "stretch", border: `1px solid ${T.accent}`, borderRadius: 8, overflow: "hidden" }}>
                            <input
                              autoFocus
                              type="number"
                              inputMode="numeric"
                              min="0"
                              max="60"
                              step="5"
                              value={s.pausa || 0}
                              onChange={(e) => aggiornaServizio(s.id, "pausa", e.target.value)}
                              onBlur={() => setModificaServizio(null)}
                              onKeyDown={(e) => { if (e.key === "Enter" || e.key === "Escape") setModificaServizio(null); }}
                              className="no-native-spinner"
                              style={{
                                fontFamily: "inherit",
                                background: "transparent",
                                color: T.text,
                                border: "none",
                                outline: "none",
                                width: 40,
                                padding: "2px 4px 2px 6px",
                                fontSize: 14,
                              }}
                            />
                            <span style={{ display: "flex", flexDirection: "column", borderLeft: `1px solid ${T.accent}` }}>
                              <button
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => aggiornaServizio(s.id, "pausa", Math.min(60, (Number(s.pausa) || 0) + 5))}
                                style={{ background: "transparent", border: "none", padding: "0 4px", cursor: "pointer", color: T.accent, lineHeight: 0 }}
                              >
                                <ChevronUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => aggiornaServizio(s.id, "pausa", Math.max(0, (Number(s.pausa) || 0) - 5))}
                                style={{ background: "transparent", border: "none", padding: "0 4px", cursor: "pointer", color: T.accent, lineHeight: 0, borderTop: `1px solid ${T.accent}` }}
                              >
                                <ChevronDown className="w-3 h-3" />
                              </button>
                            </span>
                          </span>
                        ) : (
                          <span
                            onClick={() => setModificaServizio({ id: s.id, campo: "pausa" })}
                            className="cursor-pointer flex items-center gap-1"
                            style={{ color: s.pausa > 0 ? T.accent : T.textMuted, borderBottom: `1px dashed ${s.pausa > 0 ? T.accent : T.borderStrong}` }}
                          >
                            ⏸ {s.pausa > 0 ? `Pausa: ${s.pausa} min` : "Aggiungi pausa..."}
                          </span>
                        )}
                      </div>

                      {/* NOTA — campo opzionale */}
                      <div className="mt-3">
                        {inMod("nota") ? (
                          <textarea
                            autoFocus
                            rows={2}
                            value={s.nota || ""}
                            onChange={(e) => aggiornaServizio(s.id, "nota", e.target.value)}
                            onBlur={() => setModificaServizio(null)}
                            onKeyDown={(e) => { if (e.key === "Escape") setModificaServizio(null); }}
                            placeholder="Aggiungi una nota per i clienti..."
                            style={{
                              fontFamily: "inherit",
                              fontSize: 13,
                              background: "transparent",
                              color: T.text,
                              border: `1px solid ${T.accent}`,
                              borderRadius: 8,
                              outline: "none",
                              width: "100%",
                              padding: "6px 10px",
                              resize: "none",
                            }}
                          />
                        ) : s.nota ? (
                          <div
                            onClick={() => setModificaServizio({ id: s.id, campo: "nota" })}
                            className="cursor-pointer text-xs"
                            style={{
                              color: T.textSoft,
                              borderLeft: `2px solid ${T.accent}`,
                              paddingLeft: 8,
                              fontStyle: "italic",
                            }}
                            title="Tocca per modificare la nota"
                          >
                            {s.nota}
                          </div>
                        ) : (
                          <div
                            onClick={() => setModificaServizio({ id: s.id, campo: "nota" })}
                            className="cursor-pointer text-xs"
                            style={{ color: T.textMuted, fontStyle: "italic" }}
                            title="Aggiungi nota"
                          >
                            + Aggiungi nota...
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <p className="text-xs mt-4" style={{ color: T.textMuted, fontStyle: "italic" }}>
                💡 Tocca direttamente nome, durata, prezzo, pausa o nota per modificarli. Premi Invio o tocca fuori per salvare.
              </p>
            </div>
          )}

          {/* STAFF */}
          {sezione === "staff" && (
            <div className="staff-col">
              <style>{`@media (min-width: 1024px) { .staff-col { max-width: 760px; margin-left: auto; margin-right: auto; } } .imp-bianco { background-color: #f3f3f6; } @media (min-width: 1024px) { .imp-bianco { background-color: #fff; } }`}</style>
              <div className="flex items-center justify-between mb-5">
                <div className="text-sm tracking-widest" style={{ color: T.textSoft, letterSpacing: "0.15em" }}>
                  {staff.length} / {MAX_STAFF} MEMBRI · TOCCA PER MODIFICARE
                </div>
                <button
                  onClick={nuovoStaff}
                  disabled={staff.length >= MAX_STAFF}
                  className="flex items-center gap-2 px-4 py-2 text-xs tracking-widest disabled:opacity-40"
                  style={{ backgroundColor: "#6c5ce7", color: "#fff", letterSpacing: "0.15em", borderRadius: 8 }}
                >
                  <Plus className="w-4 h-4" /> NUOVO
                </button>
              </div>
              {staff.length >= MAX_STAFF && (
                <div className="mb-4 p-3 text-sm border" style={{ backgroundColor: T.accentSoft, borderColor: T.accent, color: T.textSoft, borderRadius: 8 }}>
                  Hai raggiunto il limite di {MAX_STAFF} operatori.
                </div>
              )}
              <div className="grid md:grid-cols-3 gap-3">
                {staff.map(s => {
                  const inMod = (campo) => modificaStaff?.id === s.id && modificaStaff?.campo === campo;

                  return (
                    <div key={s.id} className="p-5 border text-center relative" style={{ backgroundColor: T.card, borderColor: T.border, borderRadius: 16, boxShadow: "0 2px 8px rgba(108,92,231,.08)" }}>
                      {/* Bottone elimina (in alto a destra) */}
                      <button
                        onClick={(e) => { e.stopPropagation(); eliminaStaff(s.id); }}
                        className="absolute top-2 right-2 p-1.5 rounded transition"
                        style={{ color: T.danger, zIndex: 10 }}
                        title="Elimina operatore"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>

                      {/* Foto o iniziali — clicca SOLO sul cerchio per caricare foto */}
                      <div className="flex justify-center mb-3">
                        <label className="cursor-pointer relative group" style={{ display: "inline-block" }}>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              uploadFoto(e.target.files[0], async (dataUrl) => {
                                const nuovoStaff = staff.map(x => x.id === s.id ? { ...x, foto: dataUrl } : x);
                                setStaff(nuovoStaff);
                                if (salone.dbId) {
                                  await supabase.from("saloni").update({ staff: nuovoStaff }).eq("id", salone.dbId);
                                }
                              });
                            }}
                          />
                          {s.foto ? (
                            <div className="w-20 h-20 rounded-full overflow-hidden border-2" style={{ borderColor: s.colore }}>
                              <img src={s.foto} alt={s.nome} className="w-full h-full object-cover" />
                            </div>
                          ) : (
                            <div className="w-20 h-20 rounded-full flex items-center justify-center text-white text-2xl" style={{ backgroundColor: s.colore }}>
                              {s.nome.split(" ").map(n => n[0]).join("").slice(0, 2)}
                            </div>
                          )}
                          {/* Overlay camera visibile solo su hover */}
                          <div className="absolute inset-0 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity" style={{ background: "rgba(0,0,0,0.35)" }}>
                            <Camera className="w-5 h-5 text-white" />
                          </div>
                        </label>
                      </div>

                      {/* NOME — clic per modificare */}
                      {inMod("nome") ? (
                        <input
                          autoFocus
                          type="text"
                          value={s.nome}
                          onChange={(e) => aggiornaStaff(s.id, "nome", e.target.value)}
                          onBlur={() => setModificaStaff(null)}
                          onKeyDown={(e) => { if (e.key === "Enter" || e.key === "Escape") setModificaStaff(null); }}
                          style={{
                            fontSize: 16,
                            fontFamily: "inherit",
                            background: "transparent",
                            color: T.text,
                            border: "none",
                            borderBottom: `2px solid ${T.accent}`,
                            outline: "none",
                            width: "100%",
                            textAlign: "center",
                            padding: "2px 0",
                          }}
                        />
                      ) : (
                        <div
                          onClick={() => setModificaStaff({ id: s.id, campo: "nome" })}
                          className="cursor-pointer inline-block"
                          style={{ borderBottom: `1px dashed ${T.border}` }}
                          title="Tocca per modificare"
                        >
                          {s.nome}
                        </div>
                      )}

                      {/* RUOLO — clic per modificare */}
                      <div className="mt-1">
                        {inMod("ruolo") ? (
                          <input
                            autoFocus
                            type="text"
                            value={s.ruolo}
                            onChange={(e) => aggiornaStaff(s.id, "ruolo", e.target.value)}
                            onBlur={() => setModificaStaff(null)}
                            onKeyDown={(e) => { if (e.key === "Enter" || e.key === "Escape") setModificaStaff(null); }}
                            style={{
                              fontSize: 12,
                              fontFamily: "inherit",
                              background: "transparent",
                              color: T.textMuted,
                              border: "none",
                              borderBottom: `1px solid ${T.accent}`,
                              outline: "none",
                              width: "80%",
                              textAlign: "center",
                              padding: "2px 0",
                            }}
                          />
                        ) : (
                          <span
                            onClick={() => setModificaStaff({ id: s.id, campo: "ruolo" })}
                            className="text-xs cursor-pointer"
                            style={{ color: T.textMuted, borderBottom: `1px dashed ${T.borderStrong}` }}
                            title="Tocca per modificare"
                          >
                            {s.ruolo}
                          </span>
                        )}
                      </div>

                      {/* Bottone rimuovi foto (solo se c'è una foto) */}
                      {s.foto && (
                        <button
                          onClick={async () => {
                            const nuovoStaff = staff.map(x => x.id === s.id ? { ...x, foto: null } : x);
                            setStaff(nuovoStaff);
                            if (salone.dbId) {
                              await supabase.from("saloni").update({ staff: nuovoStaff }).eq("id", salone.dbId);
                            }
                          }}
                          className="text-xs tracking-widest mt-3"
                          style={{ color: T.textMuted, letterSpacing: "0.15em" }}
                        >
                          RIMUOVI FOTO
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
              <p className="text-xs mt-4 text-center" style={{ color: T.textMuted, fontStyle: "italic" }}>
                💡 Tocca foto, nome o ruolo per modificarli. Premi Invio o tocca fuori per salvare.
              </p>
            </div>
          )}

          {/* RECENSIONI */}
          {sezione === "recensioni" && (
            <div className="rec-col">
              <style>{`@media (min-width: 1024px) { .rec-col { max-width: 760px; margin-left: auto; margin-right: auto; } } .imp-bianco { background-color: #f3f3f6; } @media (min-width: 1024px) { .imp-bianco { background-color: #fff; } }`}</style>
              {/* Statistiche in alto */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
                <div className="p-4 border" style={{ backgroundColor: T.card, borderColor: T.border, borderRadius: 16, boxShadow: "0 2px 8px rgba(108,92,231,.08)" }}>
                  <div className="text-xs tracking-widest" style={{ color: T.textMuted, letterSpacing: "0.15em" }}>MEDIA</div>
                  <div className="text-2xl mt-1 flex items-center gap-1">
                    {recensioni.length > 0 ? (recensioni.reduce((s, r) => s + r.stelle, 0) / recensioni.length).toFixed(1) : "—"}
                    <Star className="w-4 h-4" style={{ fill: T.accent, color: T.accent }} />
                  </div>
                </div>
                <div className="p-4 border" style={{ backgroundColor: T.card, borderColor: T.border, borderRadius: 16, boxShadow: "0 2px 8px rgba(108,92,231,.08)" }}>
                  <div className="text-xs tracking-widest" style={{ color: T.textMuted, letterSpacing: "0.15em" }}>TOTALI</div>
                  <div className="text-2xl mt-1">{recensioni.length}</div>
                </div>
                <div className="p-4 border" style={{ backgroundColor: T.card, borderColor: T.border, borderRadius: 16, boxShadow: "0 2px 8px rgba(108,92,231,.08)" }}>
                  <div className="text-xs tracking-widest" style={{ color: T.textMuted, letterSpacing: "0.15em" }}>DA RISPONDERE</div>
                  <div className="text-2xl mt-1" style={{ color: T.accent }}>{recensioni.filter(r => !r.rispostaProprietario).length}</div>
                </div>
                <div className="p-4 border" style={{ backgroundColor: T.card, borderColor: T.border, borderRadius: 16, boxShadow: "0 2px 8px rgba(108,92,231,.08)" }}>
                  <div className="text-xs tracking-widest" style={{ color: T.textMuted, letterSpacing: "0.15em" }}>SEGNALATE</div>
                  <div className="text-2xl mt-1" style={{ color: T.danger }}>{recensioni.filter(r => r.segnalata).length}</div>
                </div>
              </div>

              {/* Info sul funzionamento */}
              <div className="p-4 mb-5 border text-xs" style={{ backgroundColor: T.accentSoft, borderColor: T.accent, color: T.textSoft, lineHeight: 1.6, borderRadius: 16 }}>
                💡 <strong style={{ color: T.text }}>Come funzionano le recensioni:</strong> sono <strong>pubblicate automaticamente</strong> appena il cliente le invia. Tu puoi <strong>rispondere pubblicamente</strong> per mostrare professionalità, oppure <strong>segnalarle</strong> a Prenoty se sono offensive, false o spam (Prenoty le valuterà).
              </div>

              {/* Lista recensioni */}
              <div className="space-y-3">
                {recensioni.length === 0 ? (
                  <div className="p-12 border text-center" style={{ backgroundColor: T.card, borderColor: T.border, color: T.textMuted, borderRadius: 16, boxShadow: "0 2px 8px rgba(108,92,231,.08)" }}>
                    <Star className="w-8 h-8 mx-auto mb-2" />
                    <div>Ancora nessuna recensione ricevuta.</div>
                  </div>
                ) : (
                  recensioni.map(r => (
                    <div key={r.id} className="p-5 border" style={{ backgroundColor: r.nascosta ? "rgba(150,150,150,0.05)" : T.card, borderColor: r.segnalata ? T.danger : T.border, borderWidth: r.segnalata ? "2px" : "1px", opacity: r.nascosta ? 0.65 : 1, borderRadius: 16, boxShadow: "0 2px 8px rgba(108,92,231,.08)" }}>
                      {/* Header recensione */}
                      <div className="flex items-start justify-between mb-3">
                        <div>
                          <div className="text-sm font-medium">{r.nome}</div>
                          <div className="flex items-center gap-2 mt-1">
                            <div className="flex">
                              {[1, 2, 3, 4, 5].map(n => (
                                <Star key={n} className="w-3 h-3" style={{ fill: n <= r.stelle ? T.accent : "transparent", color: T.accent }} />
                              ))}
                            </div>
                            <span className="text-xs" style={{ color: T.textMuted }}>{r.data}</span>
                          </div>
                        </div>
                        {r.nascosta && (
                          <div className="text-xs px-2 py-1" style={{ backgroundColor: "rgba(100,100,100,0.1)", color: T.textMuted, border: `1px solid ${T.border}` }}>
                            🚫 NASCOSTA DA PRENOTY
                          </div>
                        )}
                        {r.segnalata && !r.nascosta && (
                          <div className="text-xs px-2 py-1" style={{ backgroundColor: T.dangerSoft, color: T.danger, border: `1px solid ${T.danger}` }}>
                            ⚠ SEGNALATA
                          </div>
                        )}
                      </div>

                      {/* Testo recensione */}
                      <p className="text-sm leading-relaxed mb-4" style={{ color: T.textSoft }}>"{r.testo}"</p>

                      {/* Risposta proprietario (se c'è) */}
                      {r.rispostaProprietario && (
                        <div className="p-3 mb-3 border-l-2" style={{ borderColor: T.accent, backgroundColor: T.accentSoft, borderRadius: 8 }}>
                          <div className="text-xs tracking-widest mb-1" style={{ color: T.accent, letterSpacing: "0.15em" }}>LA TUA RISPOSTA</div>
                          <p className="text-sm" style={{ color: T.text }}>{r.rispostaProprietario}</p>
                          <button
                            onClick={() => eliminaRisposta(r.id)}
                            className="text-xs mt-2 underline"
                            style={{ color: T.textMuted }}
                          >
                            Modifica/Elimina risposta
                          </button>
                        </div>
                      )}

                      {/* Form risposta (se non ha ancora risposto) */}
                      {!r.rispostaProprietario && (
                        <div className="space-y-2">
                          <textarea
                            value={risposteInCorso[r.id] || ""}
                            onChange={(e) => setRisposteInCorso({ ...risposteInCorso, [r.id]: e.target.value })}
                            placeholder="Scrivi una risposta pubblica..."
                            rows={2}
                            className="w-full p-2 border outline-none text-sm resize-none"
                            style={{ backgroundColor: T.bg, borderColor: T.border, color: T.text, fontFamily: "inherit", borderRadius: 8 }}
                          />
                          <div className="flex gap-2">
                            <button
                              onClick={() => inviaRisposta(r.id)}
                              disabled={!risposteInCorso[r.id]?.trim()}
                              className="text-xs tracking-widest disabled:opacity-30"
                              style={{ ...SALVA_PILLOLA, margin: "0 auto", padding: "9px 20px", backgroundColor: T.accent, color: "#fff", letterSpacing: "0.15em" }}
                            >
                              PUBBLICA RISPOSTA
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Azioni inferiori */}
                      <div className="flex items-center justify-between mt-4 pt-3" style={{ borderTop: `1px solid ${T.border}` }}>
                        <span className="text-xs" style={{ color: T.textMuted }}>
                          ✓ Pubblicata sulla vetrina
                        </span>
                        <button
                          onClick={() => segnalaRecensione(r.id)}
                          className="text-xs tracking-widest px-3 py-1 border"
                          style={{
                            borderColor: r.segnalata ? T.danger : T.border,
                            color: r.segnalata ? T.danger : T.textSoft,
                            letterSpacing: "0.15em",
                            borderRadius: 8,
                          }}
                        >
                          {r.segnalata ? "✓ SEGNALATA" : "🚩 SEGNALA"}
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* REPORT — LOCK SCREEN */}
          {sezione === "report" && salone.reportPassword && reportLocked && (
            <div className="flex flex-col items-center justify-center min-h-[60vh] px-4">
              <div className="w-full max-w-sm p-8 border rounded-2xl flex flex-col items-center gap-5 text-center" style={{ backgroundColor: T.card, borderColor: T.border, borderRadius: 16, boxShadow: "0 2px 8px rgba(108,92,231,.08)" }}>
                <div className="w-14 h-14 rounded-2xl flex items-center justify-center" style={{ backgroundColor: T.accentSoft }}>
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke={T.accent} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                </div>
                <div>
                  <div className="text-lg font-semibold mb-1" style={{ color: T.text }}>Report protetto</div>
                  <div className="text-sm" style={{ color: T.textMuted }}>Inserisci la password per accedere alla sezione Report</div>
                </div>
                <input
                  type="password"
                  autoComplete="new-password"
                  value={reportPwdInput}
                  onChange={e => { setReportPwdInput(e.target.value); setReportPwdError(false); }}
                  onKeyDown={e => { if (e.key === "Enter") { if (reportPwdInput === salone.reportPassword) { setReportLocked(false); setReportPwdInput(""); } else { setReportPwdError(true); } } }}
                  placeholder="••••••••"
                  className="w-full text-center text-lg tracking-widest border rounded-lg px-4 py-3 outline-none"
                  style={{ borderColor: reportPwdError ? "#e74c3c" : T.border, backgroundColor: T.bg, color: T.text, fontFamily: "inherit" }}
                  autoFocus
                />
                {reportPwdError && <div className="text-sm" style={{ color: "#e74c3c" }}>Password errata. Riprova.</div>}
                <button
                  onClick={() => { if (reportPwdInput === salone.reportPassword) { setReportLocked(false); setReportPwdInput(""); } else { setReportPwdError(true); } }}
                  className="text-sm font-bold tracking-widest"
                  style={{ ...SALVA_PILLOLA, margin: "0 auto", backgroundColor: T.accent, color: "#fff", border: "none", cursor: "pointer", fontFamily: "inherit" }}
                >
                  ACCEDI AL REPORT
                </button>
              </div>
            </div>
          )}

          {/* REPORT */}
          {sezione === "report" && (!salone.reportPassword || !reportLocked) && (() => {
            // Filtra per mese selezionato (usa data appuntamento)
            const prenMese = prenotazioni.filter(p => {
              if (!p.data) return false;
              const d = new Date(p.data);
              return d.getMonth() === meseReport.mese && d.getFullYear() === meseReport.anno;
            });
            const incassoSelMese = prenMese.reduce((s, p) => s + (p.prezzo || 0), 0);
            const clientiMese = new Set(prenMese.map(p => p.tel)).size;

            const conteggioServizi = prenMese.reduce((acc, p) => {
              const nomi = (p.servizio || "—").split(",").map(s => s.trim()).filter(Boolean);
              nomi.forEach(nome => { acc[nome] = (acc[nome] || 0) + 1; });
              return acc;
            }, {});
            const serviziOrdinati = Object.entries(conteggioServizi).sort((a, b) => b[1] - a[1]).slice(0, 5);
            const maxCount = serviziOrdinati[0]?.[1] || 1;

            return (
              <div className="space-y-6 rep-col">
                <style>{`@media (min-width: 1024px) { .rep-col { max-width: 760px; margin-left: auto; margin-right: auto; } } .imp-bianco { background-color: #f3f3f6; } @media (min-width: 1024px) { .imp-bianco { background-color: #fff; } }`}</style>
                {/* Navigazione mese */}
                <div className="flex flex-col gap-3">
                  {/* Selettori mese + anno */}
                  <div className="flex items-center gap-2 flex-wrap">
                    <select
                      value={meseReport.mese}
                      onChange={e => setMeseReport(m => ({ ...m, mese: Number(e.target.value) }))}
                      className="flex-1 md:flex-none md:w-auto min-w-[130px] px-3 py-2 text-sm border outline-none"
                      style={{ borderColor: T.border, background: T.card, color: T.text, borderRadius: 8 }}
                    >
                      {nomiMesi.map((n, i) => <option key={i} value={i}>{n}</option>)}
                    </select>
                    <select
                      value={meseReport.anno}
                      onChange={e => setMeseReport(m => ({ ...m, anno: Number(e.target.value) }))}
                      className="px-3 py-2 text-sm border outline-none"
                      style={{ borderColor: T.border, background: T.card, color: T.text, borderRadius: 8 }}
                    >
                      {Array.from({ length: 5 }, (_, i) => oggi.getFullYear() - 4 + i).map(y => (
                        <option key={y} value={y}>{y}</option>
                      ))}
                    </select>
                    {isMeseCorrente && <span className="text-xs px-2 py-1 rounded-full" style={{ background: T.accentSoft, color: T.accent }}>mese in corso</span>}
                  </div>
                  {/* Frecce navigazione */}
                  <div className="flex items-center justify-between">
                    <button onClick={mesePrec} className="flex items-center gap-2 px-4 py-2 border text-sm transition" style={{ borderColor: T.border, color: T.text, borderRadius: 8 }}>
                      <ChevronLeft className="w-4 h-4" /> Prec.
                    </button>
                    <div className="text-center">
                      <div className="text-lg font-semibold" style={{ color: T.text }}>{nomiMesi[meseReport.mese]} {meseReport.anno}</div>
                    </div>
                    <button onClick={meseSucc} disabled={isMeseCorrente} className="flex items-center gap-2 px-4 py-2 border text-sm transition disabled:opacity-30" style={{ borderColor: T.border, color: T.text, borderRadius: 8 }}>
                      Succ. <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* KPI mese selezionato */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {[
                    { lbl: "INCASSO MESE", val: `€${incassoSelMese}`, icon: Euro, colore: "#00b894", ombra: "0 10px 22px rgba(0,184,148,.25)" },
                    { lbl: "APPUNTAMENTI", val: prenMese.length, icon: Calendar, colore: "#6c5ce7", ombra: "0 10px 22px rgba(108,92,231,.28)" },
                    { lbl: "CLIENTI UNICI", val: clientiMese, icon: Users },
                  ].map((s, i) => {
                    const Ic = s.icon;
                    return (
                      <div key={i} className="p-5 border" style={s.colore ? { backgroundColor: s.colore, borderColor: s.colore, borderRadius: 16, boxShadow: s.ombra } : { backgroundColor: T.card, borderColor: T.border, borderRadius: 16, boxShadow: "0 2px 8px rgba(108,92,231,.08)" }}>
                        <div className="flex items-center gap-2 mb-3">
                          {s.colore ? (
                            <div className="flex items-center justify-center flex-shrink-0" style={{ width: 24, height: 24, borderRadius: "50%", backgroundColor: "rgba(255,255,255,.28)", color: "#fff" }}><Ic className="w-3.5 h-3.5" /></div>
                          ) : (
                            <Ic className="w-4 h-4" style={{ color: T.accent }} />
                          )}
                          <div className="text-xs tracking-widest" style={{ color: s.colore ? "#fff" : T.textMuted, letterSpacing: "0.15em" }}>{s.lbl}</div>
                        </div>
                        <div className="text-3xl font-semibold" style={{ color: s.colore ? "#fff" : T.accent }}>{s.val}</div>
                      </div>
                    );
                  })}
                </div>

                {/* Servizi più richiesti nel mese */}
                <div className="p-6 border" style={{ backgroundColor: T.card, borderColor: T.border, borderRadius: 16, boxShadow: "0 2px 8px rgba(108,92,231,.08)" }}>
                  <h3 className="text-sm tracking-widest mb-4" style={{ color: T.textSoft, letterSpacing: "0.15em" }}>SERVIZI PIÙ RICHIESTI</h3>
                  <div className="space-y-3">
                    {serviziOrdinati.length === 0 ? (
                      <p className="text-sm text-center py-8" style={{ color: T.textMuted, fontStyle: "italic" }}>
                        Nessuna prenotazione in {nomiMesi[meseReport.mese]} {meseReport.anno}.
                      </p>
                    ) : (
                      serviziOrdinati.map(([nome, count]) => (
                        <div key={nome}>
                          <div className="flex justify-between text-sm mb-1">
                            <span>{nome}</span>
                            <span style={{ color: T.textMuted }}>{count} {count === 1 ? "prenotazione" : "prenotazioni"}</span>
                          </div>
                          <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: T.border }}>
                            <div className="h-full rounded-full transition-all" style={{ width: `${Math.round((count / maxCount) * 100)}%`, backgroundColor: T.accent }} />
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Pagamenti ricevuti nel mese, per metodo */}
                {(() => {
                  const pmSalone = prenMese.filter(p => (p.metodoPagamento || "salone") === "salone");
                  const pmBonifico = prenMese.filter(p => p.metodoPagamento === "bonifico" && p.bonificoConfermato);
                  const pmOnline = prenMese.filter(p => p.metodoPagamento === "carta");
                  const totSalone = pmSalone.reduce((s, p) => s + (p.prezzo || 0), 0);
                  const totBonifico = pmBonifico.reduce((s, p) => s + (p.prezzo || 0), 0);
                  const totOnline = pmOnline.reduce((s, p) => s + (p.prezzo || 0), 0);
                  const totRicevuto = totSalone + totBonifico + totOnline;
                  const pct = (v) => totRicevuto > 0 ? Math.round((v / totRicevuto) * 100) : 0;
                  const metodi = [
                    { nome: "In salone", count: pmSalone.length, tot: totSalone, colore: "#00b894", bg: "#eafaf1", Icon: Home },
                    { nome: "Bonifico bancario", count: pmBonifico.length, tot: totBonifico, colore: "#f9a825", bg: "#fff8e1", Icon: FileText },
                    { nome: "Online (Stripe)", count: pmOnline.length, tot: totOnline, colore: T.accent, bg: T.accentSoft, Icon: CreditCard },
                  ];
                  if (prenMese.length === 0) return null;
                  return (
                    <div className="p-6 border" style={{ backgroundColor: T.card, borderColor: T.border, borderRadius: 16, boxShadow: "0 2px 8px rgba(108,92,231,.08)" }}>
                      <h3 className="text-sm tracking-widest mb-4" style={{ color: T.textSoft, letterSpacing: "0.15em" }}>PAGAMENTI RICEVUTI</h3>
                      <div>
                        {metodi.map((m) => (
                          <div key={m.nome} className="flex items-center gap-3 py-3" style={{ borderBottom: `1px solid ${T.border}` }}>
                            <div style={{ width: 36, height: 36, borderRadius: 10, background: m.bg, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                              <m.Icon className="w-4 h-4" style={{ color: m.colore }} />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="text-sm font-semibold" style={{ color: T.text }}>{m.nome}</div>
                              <div className="text-xs" style={{ color: T.textMuted }}>{m.count} {m.count === 1 ? "pagamento" : "pagamenti"}</div>
                              <div className="h-1 rounded-full overflow-hidden mt-1.5" style={{ backgroundColor: T.border }}>
                                <div className="h-full rounded-full" style={{ width: `${pct(m.tot)}%`, backgroundColor: m.colore }} />
                              </div>
                            </div>
                            <div className="text-right flex-shrink-0">
                              <div className="text-sm font-bold" style={{ color: T.text }}>€{m.tot}</div>
                              <div className="text-xs" style={{ color: T.textMuted }}>{pct(m.tot)}%</div>
                            </div>
                          </div>
                        ))}
                        <div className="flex items-center justify-between pt-3 mt-1">
                          <span className="text-xs font-semibold" style={{ color: T.textMuted }}>Totale incasso mese</span>
                          <span className="text-base font-bold" style={{ color: T.text }}>€{totRicevuto}</span>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* Extra manuali del mese */}
                {(() => {
                  const extra = prenMese.filter(p => p.extraDescrizione);
                  if (extra.length === 0) return null;
                  return (
                    <div className="p-6 border" style={{ backgroundColor: T.card, borderColor: T.border, borderRadius: 16, boxShadow: "0 2px 8px rgba(108,92,231,.08)" }}>
                      <h3 className="text-sm tracking-widest mb-4" style={{ color: T.textSoft, letterSpacing: "0.15em" }}>EXTRA AGGIUNTI IN SALONE</h3>
                      <div className="space-y-2">
                        {extra.map(p => (
                          <div key={p.id} className="flex justify-between items-center text-sm py-2 border-b" style={{ borderColor: T.border }}>
                            <div>
                              <div style={{ color: T.text }}>{p.extraDescrizione}</div>
                              <div className="text-xs mt-0.5" style={{ color: T.textMuted }}>{p.cliente} · {fmtData(p.data)}</div>
                            </div>
                            <div style={{ color: T.accent, fontWeight: 500 }}>+€{p.extraImporto || 0}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                {/* Confronto mesi — ultimi 6 */}
                {(() => {
                  const ultimi6 = Array.from({ length: 6 }, (_, i) => {
                    const d = new Date(oggi.getFullYear(), oggi.getMonth() - (5 - i), 1);
                    return { mese: d.getMonth(), anno: d.getFullYear(), label: nomiMesi[d.getMonth()].slice(0, 3) };
                  });
                  const maxInc = Math.max(...ultimi6.map(m => prenotazioni.filter(p => { if (!p.data) return false; const d = new Date(p.data); return d.getMonth() === m.mese && d.getFullYear() === m.anno; }).reduce((s, p) => s + (p.prezzo || 0), 0)), 1);
                  return (
                    <div className="p-6 border" style={{ backgroundColor: T.card, borderColor: T.border, borderRadius: 16, boxShadow: "0 2px 8px rgba(108,92,231,.08)" }}>
                      <h3 className="text-sm tracking-widest mb-5" style={{ color: T.textSoft, letterSpacing: "0.15em" }}>CONFRONTO ULTIMI 6 MESI</h3>
                      <div className="flex items-end gap-2 h-24">
                        {ultimi6.map((m, i) => {
                          const inc = prenotazioni.filter(p => { if (!p.data) return false; const d = new Date(p.data); return d.getMonth() === m.mese && d.getFullYear() === m.anno; }).reduce((s, p) => s + (p.prezzo || 0), 0);
                          const isSelected = m.mese === meseReport.mese && m.anno === meseReport.anno;
                          const h = Math.max(Math.round((inc / maxInc) * 80), inc > 0 ? 8 : 2);
                          return (
                            <button key={i} onClick={() => setMeseReport({ mese: m.mese, anno: m.anno })} className="flex-1 flex flex-col items-center gap-1" title={`${nomiMesi[m.mese]} ${m.anno}: €${inc}`}>
                              <span className="text-xs" style={{ color: T.textMuted }}>€{inc > 999 ? `${Math.round(inc/1000)}k` : inc}</span>
                              <div className="w-full rounded-t-sm transition-all" style={{ height: h, backgroundColor: isSelected ? T.accent : T.border }} />
                              <span className="text-xs" style={{ color: isSelected ? T.accent : T.textMuted, fontWeight: isSelected ? 700 : 400 }}>{m.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}
              </div>
            );
          })()}

          {/* IMPOSTAZIONI */}
          {sezione === "impostazioni" && (
            <div className="space-y-6 imp-tondo">
              <style>{`.imp-tondo input:not([type=checkbox]):not([type=file]):not([type=radio]), .imp-tondo textarea, .imp-tondo select { border-radius: 8px !important; } @media (min-width: 1024px) { .imp-tondo { max-width: 760px; margin-left: auto; margin-right: auto; } } .imp-bianco { background-color: #f3f3f6; } @media (min-width: 1024px) { .imp-bianco { background-color: #fff; } }`}</style>

              {/* IL TUO LINK DI PRENOTAZIONE */}
              {salone.slug && (
                <div className="p-6 border" style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, boxShadow: "0 2px 8px rgba(108,92,231,.08)" }}>
                  <h3 className="text-sm tracking-widest mb-1 flex items-center gap-2" style={{ color: T.accent, letterSpacing: "0.15em" }}>
                    <Link className="w-4 h-4" /> IL TUO LINK DI PRENOTAZIONE
                  </h3>
                  <p className="text-xs mb-3" style={{ color: T.textMuted }}>Condividi questo link con i tuoi clienti per ricevere prenotazioni online</p>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 p-3 text-sm" style={{ background: T.bg, border: `1px solid ${T.border}`, color: T.accent, fontFamily: "monospace", borderRadius: 8, wordBreak: "break-all" }}>
                      {`https://prenoty.com/${salone.slug}`}
                    </div>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(`https://prenoty.com/${salone.slug}`);
                        setLinkCopiato(true);
                        setTimeout(() => setLinkCopiato(false), 2500);
                      }}
                      className="px-4 py-3 text-xs tracking-widest flex-shrink-0 flex items-center gap-1.5"
                      style={{ background: linkCopiato ? "#27ae60" : T.accent, color: "#fff", border: "none", cursor: "pointer", borderRadius: 8, letterSpacing: "0.15em", transition: "background 0.2s" }}
                    >
                      {linkCopiato ? <><Check className="w-3.5 h-3.5" /> COPIATO</> : <><Copy className="w-3.5 h-3.5" /> COPIA</>}
                    </button>
                  </div>
                </div>
              )}

              {/* TIPO DI ATTIVITÀ — primo blocco perché è la scelta più importante */}
              <div className="p-6 border" style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, boxShadow: "0 2px 8px rgba(108,92,231,.08)" }}>
                <h3 className="text-sm tracking-widest mb-1" style={{ color: T.textSoft, letterSpacing: "0.15em" }}>TIPO DI ATTIVITÀ</h3>
                <p className="text-xs mb-4" style={{ color: T.textMuted }}>Determina servizi predefiniti, etichette e tagline mostrate ai clienti</p>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                  {Object.entries(CONFIG_ATTIVITA).map(([key, conf]) => {
                    const Ic = conf.icona;
                    const attivo = tipoAttivita === key;
                    return (
                      <button
                        key={key}
                        onClick={() => cambiaTipoAttivita(key)}
                        className="p-4 border transition flex flex-col items-center gap-2"
                        style={{
                          backgroundColor: attivo ? T.accentSoft : T.card,
                          borderColor: attivo ? T.accent : T.border,
                          borderWidth: attivo ? "2px" : "1px",
                          color: T.text,
                          borderRadius: 8,
                        }}
                      >
                        <Ic className="w-6 h-6" style={{ color: attivo ? T.accent : T.textSoft }} />
                        <div className="text-sm">{conf.nome}</div>
                        {attivo && (
                          <div className="text-xs tracking-widest" style={{ color: T.accent, letterSpacing: "0.15em" }}>ATTIVO</div>
                        )}
                      </button>
                    );
                  })}
                </div>

                <p className="text-xs mt-3" style={{ color: T.textMuted, fontStyle: "italic" }}>
                  💡 Cambiando attività verranno ricaricati i servizi predefiniti. Le altre impostazioni restano invariate.
                </p>
              </div>

              <div className="p-6 border" style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, boxShadow: "0 2px 8px rgba(108,92,231,.08)" }}>
                <h3 className="text-sm tracking-widest mb-4" style={{ color: T.textSoft, letterSpacing: "0.15em" }}>{tipoAttivita === "generico" ? "DATI ATTIVITÀ" : "DATI SALONE"}</h3>
                <div className="space-y-4">
                  <div>
                    <label className="text-xs tracking-widest" style={{ color: T.textMuted }}>{tipoAttivita === "generico" ? "NOME ATTIVITÀ" : "NOME SALONE"}</label>
                    <input
                      type="text"
                      value={["La mia attività", "Il mio salone"].includes(salone.nome) ? "" : salone.nome}
                      placeholder={tipoAttivita === "generico" ? "Es: Studio Rossi" : "Es: Salone Maria"}
                      onChange={(e) => {
                        const nuovoNome = e.target.value;
                        const nuovoSlug = nuovoNome.toLowerCase().trim().replace(/[^a-z0-9\s-]/g, "").replace(/\s+/g, "-").replace(/-+/g, "-");
                        setSalone({ ...salone, nome: nuovoNome, slug: nuovoSlug });
                      }}
                      className="w-full mt-1 p-3 border outline-none"
                      style={{ backgroundColor: T.bg, borderColor: T.border, color: T.text }}
                    />
                  </div>
                  <div style={{ position: "relative" }}>
                    <label className="text-xs tracking-widest" style={{ color: T.textMuted }}>INDIRIZZO</label>
                    <input
                      type="text"
                      value={salone.indirizzo}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSalone({ ...salone, indirizzo: val });
                        if (val.length < 3) { setSuggerimentiIndirizzo([]); return; }
                        clearTimeout(window._addrTimer);
                        window._addrTimer = setTimeout(async () => {
                          try {
                            const res = await fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(val)}&format=json&limit=5&addressdetails=1`, { headers: { "Accept-Language": "it" } });
                            const data = await res.json();
                            setSuggerimentiIndirizzo(data.map(d => d.display_name));
                          } catch {}
                        }, 400);
                      }}
                      onBlur={() => setTimeout(() => setSuggerimentiIndirizzo([]), 200)}
                      className="w-full mt-1 p-3 border outline-none"
                      style={{ backgroundColor: T.bg, borderColor: T.border, color: T.text }}
                      placeholder="Es: Via Roma 12, Milano"
                      autoComplete="off"
                    />
                    {suggerimentiIndirizzo.length > 0 && (
                      <div style={{ position: "absolute", top: "100%", left: 0, right: 0, zIndex: 100, background: T.card, border: `1px solid ${T.border}`, borderTop: "none", maxHeight: 220, overflowY: "auto" }}>
                        {suggerimentiIndirizzo.map((s, i) => (
                          <div
                            key={i}
                            onMouseDown={() => { setSalone(prev => ({ ...prev, indirizzo: s })); setSuggerimentiIndirizzo([]); }}
                            style={{ padding: "10px 14px", fontSize: 13, cursor: "pointer", borderBottom: `1px solid ${T.border}`, color: T.text, lineHeight: 1.4 }}
                            onMouseEnter={e => e.currentTarget.style.background = T.hover}
                            onMouseLeave={e => e.currentTarget.style.background = "transparent"}
                          >
                            {s}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  <div>
                    <label className="text-xs tracking-widest" style={{ color: T.textMuted }}>TELEFONO</label>
                    <input
                      type="tel"
                      value={salone.telefono}
                      onChange={(e) => setSalone({ ...salone, telefono: e.target.value })}
                      placeholder="Es: +39 333 1234567"
                      className="w-full mt-1 p-3 border outline-none"
                      style={{ backgroundColor: T.bg, borderColor: T.border, color: T.text }}
                    />
                  </div>
                  <div>
                    <label className="text-xs tracking-widest" style={{ color: T.textMuted }}>LOGO</label>
                    <label className="mt-2 block cursor-pointer">
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          uploadFoto(e.target.files[0], (dataUrl) => {
                            setSalone({ ...salone, logo: dataUrl });
                          }, 400);
                        }}
                      />
                      {salone.logo ? (
                        <div className="flex items-center gap-4 p-4 border" style={{ borderColor: T.border, backgroundColor: T.bg, borderRadius: 8 }}>
                          <img src={salone.logo} alt="Logo" className="w-16 h-16 object-contain" />
                          <div className="flex-1">
                            <div className="text-sm">Logo caricato</div>
                            <div className="text-xs mt-1" style={{ color: T.accent }}>Clicca per cambiare</div>
                          </div>
                          <button
                            onClick={(e) => { e.preventDefault(); setSalone({ ...salone, logo: null }); }}
                            className="text-xs tracking-widest"
                            style={{ color: T.danger, letterSpacing: "0.15em" }}
                          >
                            RIMUOVI
                          </button>
                        </div>
                      ) : (
                        <div className="p-6 border-2 border-dashed text-center transition hover:opacity-70" style={{ borderColor: T.border, color: T.textMuted, borderRadius: 8 }}>
                          <div className="text-sm">Tocca qui per caricare il logo</div>
                          <div className="text-xs mt-1" style={{ color: T.textMuted }}>PNG, JPG · ottimizzato automaticamente</div>
                        </div>
                      )}
                    </label>
                  </div>

                  {/* BOTTONE SALVA */}
                  <button
                    onClick={salvaSalone}
                    disabled={salvataggioStato === "salvataggio"}
                    className="text-sm tracking-widest"
                    style={{
                      ...SALVA_PILLOLA,
                      backgroundColor: salvataggioStato === "ok" ? "#27ae60" : T.accent,
                      color: "#fff",
                      border: "none",
                      cursor: salvataggioStato === "salvataggio" ? "wait" : "pointer",
                      letterSpacing: "0.15em",
                      opacity: salvataggioStato === "salvataggio" ? 0.7 : 1,
                    }}
                  >
                    {salvataggioStato === "salvataggio" ? "SALVATAGGIO..." : salvataggioStato === "ok" ? "✓ SALVATO" : salvataggioStato === "errore" ? "ERRORE — RIPROVA" : "SALVA IMPOSTAZIONI"}
                  </button>
                </div>
              </div>

              {/* VISUALIZZAZIONE — preferenze della dashboard del titolare */}
              <div className="p-6 border" style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, boxShadow: "0 2px 8px rgba(108,92,231,.08)" }}>
                <h3 className="text-sm tracking-widest mb-1" style={{ color: T.textSoft, letterSpacing: "0.15em" }}>VISUALIZZAZIONE</h3>
                <p className="text-xs mb-4" style={{ color: T.textMuted }}>Personalizza la tua dashboard</p>
                <label className="flex items-center justify-between cursor-pointer py-2">
                  <div className="flex-1 pr-3">
                    <div className="text-sm">Statistiche in Agenda</div>
                    <div className="text-xs mt-0.5" style={{ color: T.textMuted }}>Mostra le card con appuntamenti e incassi nella schermata Agenda</div>
                  </div>
                  <button
                    onClick={async () => {
                      const nuovo = !salone.mostraStatistiche;
                      setSalone({ ...salone, mostraStatistiche: nuovo });
                      if (salone.dbId) {
                        await supabase.from("saloni").update({ mostra_statistiche: nuovo }).eq("id", salone.dbId);
                      }
                    }}
                    className="w-10 h-6 rounded-full relative transition flex-shrink-0"
                    style={{ backgroundColor: salone.mostraStatistiche ? T.accent : T.border }}
                  >
                    <div className="w-4 h-4 bg-white rounded-full absolute top-1 transition" style={{ left: salone.mostraStatistiche ? "calc(100% - 20px)" : "4px" }} />
                  </button>
                </label>

                {/* PASSWORD REPORT */}
                <div className="border-t pt-4 mt-2" style={{ borderColor: T.border }}>
                  <div className="flex items-center justify-between">
                    <div className="flex-1 pr-3">
                      <div className="text-sm">Password sezione Report</div>
                      <div className="text-xs mt-0.5" style={{ color: T.textMuted }}>
                        {salone.reportPassword
                          ? <span style={{ color: "#00b894" }}>● Attiva — solo con password si accede al Report</span>
                          : "Proteggi il Report con una password per uso esclusivo del titolare"}
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        if (!salone.reportPassword) {
                          if (pwdImpostazMode === "set") {
                            // Richiudo il form se il toggle viene ricliccato
                            setPwdImpostazMode(""); setPwdImpostazInput(""); setPwdImpostazConfirm("");
                          } else {
                            // Attivo toggle: mostro form impostazione
                            setPwdImpostazInput(""); setPwdImpostazConfirm(""); setPwdImpostazMode("set");
                          }
                        } else {
                          // Disattivo toggle: chiedo la password corrente prima
                          setPwdImpostazInput(""); setPwdImpostazConfirm(""); setPwdImpostazMode("disable");
                        }
                      }}
                      className="w-10 h-6 rounded-full relative transition flex-shrink-0"
                      style={{ backgroundColor: (salone.reportPassword || pwdImpostazMode === "set") ? T.accent : T.border }}
                    >
                      <div className="w-4 h-4 bg-white rounded-full absolute top-1 transition" style={{ left: (salone.reportPassword || pwdImpostazMode === "set") ? "calc(100% - 20px)" : "4px" }} />
                    </button>
                  </div>

                  {/* Form ATTIVAZIONE — toggle appena cliccato su ON, nessuna password ancora */}
                  {pwdImpostazMode === "set" && !salone.reportPassword && (
                    <div className="mt-4 flex flex-col gap-3">
                      <div className="text-xs" style={{ color: T.textMuted }}>Scegli una password per proteggere il Report</div>
                      <div className="flex gap-2">
                        <input type="password" autoComplete="new-password" value={pwdImpostazInput} onChange={e => setPwdImpostazInput(e.target.value)} placeholder="Nuova password..." className="flex-1 border rounded-lg px-3 py-2 text-sm outline-none" style={{ borderColor: T.border, backgroundColor: T.bg, color: T.text, fontFamily: "inherit" }} />
                        <input type="password" autoComplete="new-password" value={pwdImpostazConfirm} onChange={e => setPwdImpostazConfirm(e.target.value)} placeholder="Conferma..." className="flex-1 border rounded-lg px-3 py-2 text-sm outline-none" style={{ borderColor: T.border, backgroundColor: T.bg, color: T.text, fontFamily: "inherit" }} />
                      </div>
                      <div className="flex gap-2">
                        <button onClick={async () => {
                          if (!pwdImpostazInput) return alert("Inserisci una password.");
                          if (pwdImpostazInput !== pwdImpostazConfirm) return alert("Le password non corrispondono.");
                          setSalone(s => ({ ...s, reportPassword: pwdImpostazInput }));
                          if (salone.dbId && !(await salvaSegreti(salone.dbId, { report_password: pwdImpostazInput }))) await supabase.from("saloni").update({ report_password: pwdImpostazInput }).eq("id", salone.dbId);
                          setPwdImpostazMode(""); setPwdImpostazInput(""); setPwdImpostazConfirm("");
                        }} className="px-4 py-2 text-xs font-bold tracking-widest rounded-lg" style={{ backgroundColor: T.accent, color: "#fff", border: "none", cursor: "pointer", fontFamily: "inherit" }}>SALVA PASSWORD</button>
                        <button onClick={() => setPwdImpostazMode("")} className="px-4 py-2 text-xs tracking-widest rounded-lg" style={{ background: "transparent", border: `1px solid ${T.border}`, color: T.textMuted, cursor: "pointer", fontFamily: "inherit" }}>Annulla</button>
                      </div>
                    </div>
                  )}

                  {/* Sezione quando password È già attiva */}
                  {salone.reportPassword && (
                    <div className="mt-3 flex flex-col gap-2">

                      {/* Pulsanti azioni */}
                      {pwdImpostazMode === "" && (
                        <div className="flex gap-3">
                          <button onClick={() => { setPwdImpostazMode("change"); setPwdImpostazInput(""); setPwdImpostazConfirm(""); }} className="text-xs font-semibold" style={{ color: T.accent, background: "none", border: "none", cursor: "pointer", padding: 0, fontFamily: "inherit" }}>Cambia password</button>
                          <span style={{ color: T.border }}>·</span>
                          <button onClick={() => { setPwdImpostazMode("recover"); setPwdImpostazInput(""); }} className="text-xs" style={{ color: T.textMuted, background: "none", border: "none", cursor: "pointer", padding: 0, fontFamily: "inherit" }}>Ho dimenticato la password?</button>
                        </div>
                      )}

                      {/* Form CAMBIO password */}
                      {pwdImpostazMode === "change" && (
                        <div className="flex flex-col gap-3 mt-1">
                          <div className="text-xs" style={{ color: T.textMuted }}>Inserisci la password attuale e poi quella nuova</div>
                          <input type="password" autoComplete="new-password" value={pwdImpostazInput} onChange={e => setPwdImpostazInput(e.target.value)} placeholder="Password attuale..." className="border rounded-lg px-3 py-2 text-sm outline-none" style={{ borderColor: T.border, backgroundColor: T.bg, color: T.text, fontFamily: "inherit" }} />
                          <div className="flex gap-2">
                            <input type="password" autoComplete="new-password" value={pwdImpostazConfirm} onChange={e => setPwdImpostazConfirm(e.target.value)} placeholder="Nuova password..." className="flex-1 border rounded-lg px-3 py-2 text-sm outline-none" style={{ borderColor: T.border, backgroundColor: T.bg, color: T.text, fontFamily: "inherit" }} />
                            <input type="password" autoComplete="new-password" value={pwdImpostazConfirm2} onChange={e => setPwdImpostazConfirm2(e.target.value)} placeholder="Conferma nuova..." className="flex-1 border rounded-lg px-3 py-2 text-sm outline-none" style={{ borderColor: T.border, backgroundColor: T.bg, color: T.text, fontFamily: "inherit" }} />
                          </div>
                          <div className="flex gap-2">
                            <button onClick={async () => {
                              if (pwdImpostazInput !== salone.reportPassword) return alert("Password attuale errata.");
                              if (!pwdImpostazConfirm) return alert("Inserisci la nuova password.");
                              if (pwdImpostazConfirm !== pwdImpostazConfirm2) return alert("Le nuove password non corrispondono.");
                              setSalone(s => ({ ...s, reportPassword: pwdImpostazConfirm }));
                              if (salone.dbId && !(await salvaSegreti(salone.dbId, { report_password: pwdImpostazConfirm }))) await supabase.from("saloni").update({ report_password: pwdImpostazConfirm }).eq("id", salone.dbId);
                              setPwdImpostazMode(""); setPwdImpostazInput(""); setPwdImpostazConfirm(""); setPwdImpostazConfirm2("");
                            }} className="px-4 py-2 text-xs font-bold tracking-widest rounded-lg" style={{ backgroundColor: T.accent, color: "#fff", border: "none", cursor: "pointer", fontFamily: "inherit" }}>AGGIORNA</button>
                            <button onClick={() => setPwdImpostazMode("")} className="px-4 py-2 text-xs tracking-widest rounded-lg" style={{ background: "transparent", border: `1px solid ${T.border}`, color: T.textMuted, cursor: "pointer", fontFamily: "inherit" }}>Annulla</button>
                          </div>
                        </div>
                      )}

                      {/* Form DISATTIVAZIONE — richiede password corrente */}
                      {pwdImpostazMode === "disable" && (
                        <div className="flex flex-col gap-3 mt-1">
                          <div className="text-xs" style={{ color: T.textMuted }}>Inserisci la password attuale per disattivare la protezione</div>
                          <div className="flex gap-2">
                            <input type="password" autoComplete="new-password" value={pwdImpostazInput} onChange={e => setPwdImpostazInput(e.target.value)} placeholder="Password attuale..." className="flex-1 border rounded-lg px-3 py-2 text-sm outline-none" style={{ borderColor: T.border, backgroundColor: T.bg, color: T.text, fontFamily: "inherit" }} />
                            <button onClick={async () => {
                              if (pwdImpostazInput !== salone.reportPassword) return alert("Password errata.");
                              setSalone(s => ({ ...s, reportPassword: "" }));
                              if (salone.dbId) { await salvaSegreti(salone.dbId, { report_password: null }); await supabase.from("saloni").update({ report_password: null }).eq("id", salone.dbId); }
                              setPwdImpostazMode(""); setPwdImpostazInput("");
                            }} className="px-4 py-2 text-xs font-bold tracking-widest rounded-lg" style={{ backgroundColor: "#e74c3c", color: "#fff", border: "none", cursor: "pointer", fontFamily: "inherit" }}>DISATTIVA</button>
                            <button onClick={() => setPwdImpostazMode("")} className="px-4 py-2 text-xs tracking-widest rounded-lg" style={{ background: "transparent", border: `1px solid ${T.border}`, color: T.textMuted, cursor: "pointer", fontFamily: "inherit" }}>Annulla</button>
                          </div>
                        </div>
                      )}

                      {/* INDIZIO PASSWORD */}
                      {pwdImpostazMode === "recover" && (() => {
                        const pwd = salone.reportPassword || "";
                        const indizio = pwd.length <= 2
                          ? pwd[0] + "•".repeat(Math.max(pwd.length - 1, 1))
                          : pwd.slice(0, 2) + "•".repeat(Math.max(pwd.length - 4, 1)) + pwd.slice(-2);
                        return (
                          <div className="flex flex-col gap-2 mt-1 p-3 rounded-lg" style={{ backgroundColor: T.accentSoft }}>
                            <div className="text-xs font-semibold" style={{ color: T.accent }}>Indizio password</div>
                            <div className="text-sm font-bold tracking-widest mt-1 p-2 rounded" style={{ backgroundColor: T.bg, color: T.text, letterSpacing: "0.15em" }}>{indizio}</div>
                            <div className="text-xs" style={{ color: T.textMuted }}>Continui a non ricordarla? Contatta l'assistenza per reimpostarla.</div>
                            <button onClick={() => setPwdImpostazMode("")} className="self-start text-xs mt-1" style={{ color: T.textMuted, background: "none", border: "none", cursor: "pointer", padding: 0, fontFamily: "inherit" }}>Chiudi</button>
                          </div>
                        );
                      })()}

                    </div>
                  )}
                </div>
              </div>

              {/* GESTIONE PRENOTAZIONI */}
              <div className="p-6 border" style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, boxShadow: "0 2px 8px rgba(108,92,231,.08)" }}>
                <h3 className="text-sm tracking-widest mb-1" style={{ color: T.textSoft, letterSpacing: "0.15em" }}>GESTIONE PRENOTAZIONI</h3>
                <p className="text-xs mb-4" style={{ color: T.textMuted }}>Regole che si applicano a tutte le prenotazioni — online e manuali</p>
                <label className="flex items-center justify-between cursor-pointer py-2">
                  <div className="flex-1 pr-3">
                    <div className="text-sm">Limite prenotazioni per stesso orario</div>
                    <div className="text-xs mt-0.5" style={{ color: T.textMuted }}>
                      Controlla quanti clienti possono prenotare lo stesso orario.<br />
                      <span style={{ color: "#00b894" }}>● Attivo</span> — ogni orario può essere prenotato da massimo {salone.limiteSovrapposizione ?? 3} {(salone.limiteSovrapposizione ?? 3) === 1 ? "cliente" : "clienti"}. Dal {(salone.limiteSovrapposizione ?? 3) + 1}° in poi quell'orario non è più disponibile.<br />
                      <span style={{ color: T.textMuted }}>● Disattivo</span> — questa regola è disattivata.
                    </div>
                  </div>
                  <button
                    onClick={async () => {
                      const nuovo = !salone.bloccoSovrapposizione;
                      // Le due regole si escludono: accendendo questa si spegne "Blocco orari già occupati"
                      setSalone({ ...salone, bloccoSovrapposizione: nuovo, ...(nuovo && { bloccoOccupato: false }) });
                      if (salone.dbId) {
                        await supabase.from("saloni").update({ blocco_sovrapposizione: nuovo, ...(nuovo && { blocco_occupato: false }) }).eq("id", salone.dbId);
                      }
                    }}
                    className="w-10 h-6 rounded-full relative transition flex-shrink-0"
                    style={{ backgroundColor: salone.bloccoSovrapposizione ? T.accent : T.border }}
                  >
                    <div className="w-4 h-4 bg-white rounded-full absolute top-1 transition" style={{ left: salone.bloccoSovrapposizione ? "calc(100% - 20px)" : "4px" }} />
                  </button>
                </label>

                {salone.bloccoSovrapposizione && (
                  <div className="flex items-center justify-between gap-3 pb-2">
                    <div className="text-xs" style={{ color: T.textMuted }}>Quanti clienti possono prenotare lo stesso orario</div>
                    <select
                      value={salone.limiteSovrapposizione ?? 3}
                      onChange={async (e) => {
                        const nuovo = Number(e.target.value);
                        setSalone({ ...salone, limiteSovrapposizione: nuovo });
                        if (salone.dbId) {
                          await supabase.from("saloni").update({ limite_sovrapposizione: nuovo }).eq("id", salone.dbId);
                        }
                      }}
                      className="px-3 py-2 text-sm flex-shrink-0"
                      style={{ backgroundColor: T.card, color: T.text, border: `1px solid ${T.border}`, borderRadius: 8, fontFamily: "inherit" }}
                    >
                      {Array.from({ length: 20 }, (_, i) => i + 1).map(n => (
                        <option key={n} value={n}>{n}</option>
                      ))}
                    </select>
                  </div>
                )}

                <div style={{ borderTop: `0.5px solid ${T.border}`, margin: "8px 0" }} />

                <label className="flex items-center justify-between cursor-pointer py-2">
                  <div className="flex-1 pr-3">
                    <div className="text-sm">Blocco orari già occupati</div>
                    <div className="text-xs mt-0.5" style={{ color: T.textMuted }}>
                      Utile se lavori da solo o se hai più operatori: ogni orario mostra la disponibilità dell'operatore scelto dal cliente.<br />
                      <span style={{ color: "#00b894" }}>● Attivo</span> — se un operatore è già occupato in quell'orario, i clienti che scelgono lui non lo vedranno disponibile. Chi sceglie un altro operatore libero potrà prenotare normalmente.<br />
                      <span style={{ color: T.textMuted }}>● Disattivo</span> — questa regola è disattivata.
                    </div>
                  </div>
                  <button
                    onClick={async () => {
                      const nuovo = !salone.bloccoOccupato;
                      // Le due regole si escludono: accendendo questa si spegne "Limite prenotazioni per stesso orario"
                      setSalone({ ...salone, bloccoOccupato: nuovo, ...(nuovo && { bloccoSovrapposizione: false }) });
                      if (salone.dbId) {
                        await supabase.from("saloni").update({ blocco_occupato: nuovo, ...(nuovo && { blocco_sovrapposizione: false }) }).eq("id", salone.dbId);
                      }
                    }}
                    className="w-10 h-6 rounded-full relative transition flex-shrink-0"
                    style={{ backgroundColor: salone.bloccoOccupato ? T.accent : T.border }}
                  >
                    <div className="w-4 h-4 bg-white rounded-full absolute top-1 transition" style={{ left: salone.bloccoOccupato ? "calc(100% - 20px)" : "4px" }} />
                  </button>
                </label>

                {!salone.bloccoSovrapposizione && !salone.bloccoOccupato && (
                  <div className="flex items-start gap-2.5 mt-2 px-3 py-2.5 text-xs" style={{ backgroundColor: "#f9ca24", border: "1px solid #e0b400", borderRadius: 10, color: "#4a3200" }}>
                    <Info className="w-4 h-4 flex-shrink-0" style={{ marginTop: 1 }} />
                    <div><span className="font-semibold">Nessun limite attivo.</span> Chiunque può prenotare alla stessa ora, anche con lo stesso operatore.</div>
                  </div>
                )}

                <div style={{ borderTop: `0.5px solid ${T.border}`, margin: "8px 0" }} />

                <label className="flex items-center justify-between cursor-pointer py-2">
                  <div className="flex-1 pr-3">
                    <div className="text-sm">Servizi entro l'orario di chiusura</div>
                    <div className="text-xs mt-0.5" style={{ color: T.textMuted }}>
                      I clienti che prenotano online vedono solo gli orari in cui il servizio finisce prima della chiusura.<br />
                      <span style={{ color: "#00b894" }}>● Attivo</span> — se chiudi alle 18:00, un servizio di 40 min si può prenotare al massimo alle 17:20. Vale anche per la pausa tra mattina e pomeriggio. Gli appuntamenti inseriti da te non sono bloccati.<br />
                      <span style={{ color: T.textMuted }}>● Disattivo</span> — questa regola è disattivata.
                    </div>
                  </div>
                  <button
                    onClick={async () => {
                      const nuovo = !salone.bloccoOrarioChiusura;
                      setSalone({ ...salone, bloccoOrarioChiusura: nuovo });
                      if (salone.dbId) await supabase.from("saloni").update({ blocco_orario_chiusura: nuovo }).eq("id", salone.dbId);
                    }}
                    className="w-10 h-6 rounded-full relative transition flex-shrink-0"
                    style={{ backgroundColor: salone.bloccoOrarioChiusura ? T.accent : T.border }}
                  >
                    <div className="w-4 h-4 bg-white rounded-full absolute top-1 transition" style={{ left: salone.bloccoOrarioChiusura ? "calc(100% - 20px)" : "4px" }} />
                  </button>
                </label>

                <div style={{ borderTop: `0.5px solid ${T.border}`, margin: "8px 0" }} />

                <div className="flex items-center justify-between py-2">
                  <div className="flex-1 pr-3">
                    <div className="text-sm">Finestra di prenotazione</div>
                    <div className="text-xs mt-0.5" style={{ color: T.textMuted }}>Quanto in anticipo i clienti possono prenotare online.</div>
                  </div>
                  <select
                    value={salone.prenotazioneAnticipo}
                    onChange={async (e) => {
                      const val = e.target.value;
                      setSalone({ ...salone, prenotazioneAnticipo: val });
                      if (salone.dbId) await supabase.from("saloni").update({ prenotazione_anticipo: val }).eq("id", salone.dbId);
                    }}
                    className="p-2 border outline-none text-sm"
                    style={{ backgroundColor: T.bg, borderColor: T.border, color: T.text, minWidth: 130 }}
                  >
                    <option value="2sett">2 settimane</option>
                    <option value="1mese">1 mese</option>
                    <option value="2mesi">2 mesi</option>
                    <option value="3mesi">3 mesi</option>
                  </select>
                </div>
              </div>

              {/* CHIUSURA PER FERIE */}
              <div className="p-6 border" style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, boxShadow: "0 2px 8px rgba(108,92,231,.08)" }}>
                <h3 className="text-sm tracking-widest mb-1" style={{ color: T.textSoft, letterSpacing: "0.15em" }}>CHIUSURA PER FERIE</h3>
                <p className="text-xs mb-4" style={{ color: T.textMuted }}>I clienti vedranno un avviso e non potranno prenotare nei giorni indicati.</p>
                <label className="flex items-center justify-between cursor-pointer py-2">
                  <div className="flex-1 pr-3">
                    <div className="text-sm">Ferie attive</div>
                    <div className="text-xs mt-0.5" style={{ color: T.textMuted }}>
                      <span style={{ color: "#00b894" }}>● Attivo</span> — il salone risulta chiuso nelle date indicate. I clienti non possono prenotare.<br />
                      <span style={{ color: T.textMuted }}>● Disattivo</span> — questa regola è disattivata.
                    </div>
                  </div>
                  <button
                    onClick={async () => {
                      const nuovo = !salone.ferieAttive;
                      setSalone({ ...salone, ferieAttive: nuovo });
                      if (salone.dbId) await supabase.from("saloni").update({ ferie_attive: nuovo }).eq("id", salone.dbId);
                    }}
                    className="w-10 h-6 rounded-full relative transition flex-shrink-0"
                    style={{ backgroundColor: salone.ferieAttive ? T.accent : T.border }}
                  >
                    <div className="w-4 h-4 bg-white rounded-full absolute top-1 transition" style={{ left: salone.ferieAttive ? "calc(100% - 20px)" : "4px" }} />
                  </button>
                </label>
                <div style={{ borderTop: `0.5px solid ${T.border}`, margin: "10px 0" }} />
                <div className="flex gap-4 flex-wrap mb-3">
                  <div>
                    <div className="text-xs mb-1" style={{ color: T.textMuted }}>Dal</div>
                    <input type="date" value={salone.ferieDal}
                      onChange={(e) => setSalone({ ...salone, ferieDal: e.target.value })}
                      className="p-2 border outline-none text-sm"
                      style={{ backgroundColor: T.bg, borderColor: T.border, color: T.text }} />
                  </div>
                  <div>
                    <div className="text-xs mb-1" style={{ color: T.textMuted }}>Al</div>
                    <input type="date" value={salone.ferieAl}
                      onChange={(e) => setSalone({ ...salone, ferieAl: e.target.value })}
                      className="p-2 border outline-none text-sm"
                      style={{ backgroundColor: T.bg, borderColor: T.border, color: T.text }} />
                  </div>
                </div>
                <div className="text-xs mb-1" style={{ color: T.textMuted }}>Messaggio ai clienti (opzionale)</div>
                <input type="text" value={salone.ferieMessaggio} maxLength={120}
                  placeholder="es. Siamo in ferie! Torniamo il 21 agosto, ci vediamo presto."
                  onChange={(e) => setSalone({ ...salone, ferieMessaggio: e.target.value })}
                  className="w-full p-2 border outline-none text-sm"
                  style={{ backgroundColor: T.bg, borderColor: T.border, color: T.text }} />
                <button
                  onClick={async () => {
                    if (!salone.dbId) return;
                    await supabase.from("saloni").update({ ferie_dal: salone.ferieDal || null, ferie_al: salone.ferieAl || null, ferie_messaggio: salone.ferieMessaggio }).eq("id", salone.dbId);
                    setSalone(prev => ({ ...prev, _ferieSalvato: true }));
                    setTimeout(() => setSalone(prev => ({ ...prev, _ferieSalvato: false })), 2000);
                  }}
                  className="mt-3 px-5 py-2 text-xs tracking-widest"
                  style={{ backgroundColor: salone._ferieSalvato ? "#00b894" : T.accent, color: "#fff", border: "none", cursor: "pointer", letterSpacing: "0.12em", borderRadius: 8 }}
                >
                  {salone._ferieSalvato ? "✓ SALVATO" : "SALVA DATE"}
                </button>
              </div>

              {/* CHIUSURE TEMPORANEE */}
              <div className="p-6 border" style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, boxShadow: "0 2px 8px rgba(108,92,231,.08)" }}>
                <h3 className="text-sm tracking-widest mb-1" style={{ color: T.textSoft, letterSpacing: "0.15em" }}>CHIUSURE TEMPORANEE</h3>
                <p className="text-xs mb-4" style={{ color: T.textMuted }}>Blocca fasce orarie specifiche in un giorno — utile per commissioni, pause o imprevisti.</p>
                {(salone.chiusureTemporanee || []).length > 0 && (
                  <div className="mb-4">
                    {salone.chiusureTemporanee.map((c) => (
                      <div key={c.id} className="flex items-center gap-3 p-3 mb-2" style={{ backgroundColor: T.bg, border: `0.5px solid ${T.border}`, borderRadius: 8 }}>
                        <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: T.accent }} />
                        <div className="flex-1">
                          <div className="text-sm">{c.giorno} · {c.dalle} – {c.alle}</div>
                          {c.motivo && <div className="text-xs mt-0.5" style={{ color: T.textMuted }}>{c.motivo}</div>}
                        </div>
                        <button onClick={async () => {
                          const nuove = salone.chiusureTemporanee.filter(x => x.id !== c.id);
                          setSalone({ ...salone, chiusureTemporanee: nuove });
                          if (salone.dbId) await supabase.from("saloni").update({ chiusure_temporanee: nuove }).eq("id", salone.dbId);
                        }} style={{ color: T.textMuted, background: "none", border: "none", cursor: "pointer", fontSize: 18, lineHeight: 1 }}>×</button>
                      </div>
                    ))}
                  </div>
                )}
                <div style={{ borderTop: `0.5px solid ${T.border}`, margin: "10px 0" }} />
                <div className="text-xs mb-2" style={{ color: T.textMuted }}>Aggiungi chiusura</div>
                {(() => {
                  const [nuovaC, setNuovaC] = [salone._nuovaChiusura || {}, (v) => setSalone({ ...salone, _nuovaChiusura: v })];
                  return (
                    <div className="flex gap-3 flex-wrap items-end">
                      <div>
                        <div className="text-xs mb-1" style={{ color: T.textMuted }}>Giorno</div>
                        <input type="date" value={nuovaC.giorno || ""}
                          onChange={(e) => setNuovaC({ ...nuovaC, giorno: e.target.value })}
                          className="p-2 border outline-none text-sm"
                          style={{ backgroundColor: T.bg, borderColor: T.border, color: T.text }} />
                      </div>
                      <div>
                        <div className="text-xs mb-1" style={{ color: T.textMuted }}>Dalle</div>
                        <input type="time" value={nuovaC.dalle || ""}
                          onChange={(e) => setNuovaC({ ...nuovaC, dalle: e.target.value })}
                          className="p-2 border outline-none text-sm"
                          style={{ backgroundColor: T.bg, borderColor: T.border, color: T.text }} />
                      </div>
                      <div>
                        <div className="text-xs mb-1" style={{ color: T.textMuted }}>Alle</div>
                        <input type="time" value={nuovaC.alle || ""}
                          onChange={(e) => setNuovaC({ ...nuovaC, alle: e.target.value })}
                          className="p-2 border outline-none text-sm"
                          style={{ backgroundColor: T.bg, borderColor: T.border, color: T.text }} />
                      </div>
                      <div>
                        <div className="text-xs mb-1" style={{ color: T.textMuted }}>Motivo (opz.)</div>
                        <input type="text" value={nuovaC.motivo || ""} placeholder="es. commissioni"
                          onChange={(e) => setNuovaC({ ...nuovaC, motivo: e.target.value })}
                          className="p-2 border outline-none text-sm"
                          style={{ backgroundColor: T.bg, borderColor: T.border, color: T.text, minWidth: 150 }} />
                      </div>
                      <button onClick={async () => {
                        if (!nuovaC.giorno || !nuovaC.dalle || !nuovaC.alle) return;
                        const nuove = [...(salone.chiusureTemporanee || []), { id: Date.now(), ...nuovaC }];
                        setSalone({ ...salone, chiusureTemporanee: nuove, _nuovaChiusura: {} });
                        if (salone.dbId) await supabase.from("saloni").update({ chiusure_temporanee: nuove }).eq("id", salone.dbId);
                      }} className="p-2 px-4 text-sm" style={{ backgroundColor: T.accent, color: "#fff", border: "none", cursor: "pointer", borderRadius: 8 }}>
                        + Aggiungi
                      </button>
                    </div>
                  );
                })()}
              </div>

              <div className="p-6 border" style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, boxShadow: "0 2px 8px rgba(108,92,231,.08)" }}>
                <h3 className="text-sm tracking-widest mb-1" style={{ color: T.textSoft, letterSpacing: "0.15em" }}>VETRINA PUBBLICA</h3>
                <p className="text-xs mb-4" style={{ color: T.textMuted }}>Tutto quello che il cliente vede sulla pagina di prenotazione</p>

                {/* DESCRIZIONE */}
                <div className="mb-5">
                  <label className="text-xs tracking-widest" style={{ color: T.textMuted }}>DESCRIZIONE DEL SALONE</label>
                  <textarea
                    value={salone.descrizione}
                    onChange={(e) => setSalone({ ...salone, descrizione: e.target.value })}
                    rows={3}
                    placeholder="Racconta il tuo salone in 2-3 righe..."
                    className="w-full mt-1 p-3 border outline-none resize-none"
                    style={{ backgroundColor: T.bg, borderColor: T.border, color: T.text, fontFamily: "inherit", fontSize: 14 }}
                  />
                  <div className="text-xs mt-1" style={{ color: T.textMuted }}>{salone.descrizione.length} / 300 caratteri</div>
                </div>

                {/* EMAIL */}
                <div className="mb-5">
                  <label className="text-xs tracking-widest" style={{ color: T.textMuted }}>EMAIL DI CONTATTO</label>
                  <input
                    type="email"
                    value={salone.email}
                    onChange={(e) => setSalone({ ...salone, email: e.target.value })}
                    placeholder="info@tuosalone.it"
                    className="w-full mt-1 p-3 border outline-none"
                    style={{ backgroundColor: T.bg, borderColor: T.border, color: T.text }}
                  />
                </div>

                {/* FOTO DI COPERTINA */}
                <div className="mb-5">
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-xs tracking-widest" style={{ color: T.textMuted }}>FOTO DI COPERTINA</label>
                    {salone.copertina && (
                      <div className="flex gap-4">
                        <label className="cursor-pointer text-xs tracking-widest" style={{ color: T.accent, letterSpacing: "0.15em" }}>
                          <input type="file" accept="image/*" className="hidden"
                            onChange={(e) => {
                              uploadFoto(e.target.files[0], (dataUrl) => {
                                setSalone(prev => ({ ...prev, copertina: dataUrl }));
                              }, 1400);
                            }}
                          />
                          CAMBIA
                        </label>
                        <button
                          onClick={() => setSalone(prev => ({ ...prev, copertina: null, copertina_y: 50 }))}
                          className="text-xs tracking-widest"
                          style={{ color: T.danger, background: "none", border: "none", cursor: "pointer", letterSpacing: "0.15em" }}
                        >
                          RIMUOVI
                        </button>
                      </div>
                    )}
                  </div>

                  {salone.copertina ? (
                    <div
                      className="relative w-full overflow-hidden select-none border"
                      style={{ aspectRatio: "820 / 312", borderColor: T.border, cursor: "ns-resize" }}
                      onMouseDown={(e) => {
                        const startY = e.clientY;
                        const startVal = salone.copertina_y;
                        const h = e.currentTarget.getBoundingClientRect().height;
                        const onMove = (ev) => {
                          const delta = ((ev.clientY - startY) / h) * 100 * 2;
                          setSalone(prev => ({ ...prev, copertina_y: Math.min(100, Math.max(0, Math.round(startVal - delta))) }));
                        };
                        const onUp = () => { window.removeEventListener("mousemove", onMove); window.removeEventListener("mouseup", onUp); };
                        window.addEventListener("mousemove", onMove);
                        window.addEventListener("mouseup", onUp);
                      }}
                      onTouchStart={(e) => {
                        const startY = e.touches[0].clientY;
                        const startVal = salone.copertina_y;
                        const h = e.currentTarget.getBoundingClientRect().height;
                        const onMove = (ev) => {
                          ev.preventDefault();
                          const delta = ((ev.touches[0].clientY - startY) / h) * 100 * 2;
                          setSalone(prev => ({ ...prev, copertina_y: Math.min(100, Math.max(0, Math.round(startVal - delta))) }));
                        };
                        const onEnd = () => { window.removeEventListener("touchmove", onMove); window.removeEventListener("touchend", onEnd); };
                        window.addEventListener("touchmove", onMove, { passive: false });
                        window.addEventListener("touchend", onEnd);
                      }}
                    >
                      <img
                        src={salone.copertina}
                        alt="Copertina"
                        className="w-full h-full object-cover pointer-events-none"
                        style={{ objectPosition: `center ${salone.copertina_y}%` }}
                        draggable={false}
                      />
                      <div className="absolute bottom-2 left-3 text-xs pointer-events-none" style={{ color: "rgba(255,255,255,0.9)", letterSpacing: "0.05em", textShadow: "0 1px 4px rgba(0,0,0,0.9)" }}>
                        ↕ Trascina per riposizionare
                      </div>
                    </div>
                  ) : (
                    <label className="cursor-pointer block">
                      <input type="file" accept="image/*" className="hidden"
                        onChange={(e) => {
                          uploadFoto(e.target.files[0], (dataUrl) => {
                            setSalone(prev => ({ ...prev, copertina: dataUrl, copertina_y: 50 }));
                          }, 1400);
                        }}
                      />
                      <div className="p-8 border-2 border-dashed text-center transition hover:opacity-70" style={{ borderColor: T.border, color: T.textMuted }}>
                        <div className="mb-2" style={{display:"flex",justifyContent:"center"}}>
                          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke={T.accent} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                            <rect x="3" y="3" width="18" height="18" rx="3"/>
                            <circle cx="8.5" cy="8.5" r="1.5"/>
                            <polyline points="21 15 16 10 5 21"/>
                          </svg>
                        </div>
                        <div className="text-sm">Tocca per caricare la foto di copertina</div>
                        <div className="text-xs mt-1">Formato orizzontale consigliato · ottimizzata automaticamente</div>
                      </div>
                    </label>
                  )}
                </div>

                {/* GALLERIA */}
                <div className="mb-5">
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-xs tracking-widest" style={{ color: T.textMuted }}>GALLERIA FOTO ({salone.galleria.length}/12)</label>
                    {salone.galleria.length < 12 && (
                      <label className="cursor-pointer text-xs tracking-widest flex items-center gap-1" style={{ color: T.accent, letterSpacing: "0.15em" }}>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            uploadFoto(e.target.files[0], (dataUrl) => {
                              setSalone({ ...salone, galleria: [...salone.galleria, { url: dataUrl, y: 50 }] });
                            });
                          }}
                        />
                        <Plus className="w-3 h-3" /> AGGIUNGI
                      </label>
                    )}
                  </div>
                  {salone.galleria.length === 0 ? (
                    <div className="p-6 border-2 border-dashed text-center" style={{ borderColor: T.border, color: T.textMuted }}>
                      <Camera className="w-6 h-6 mx-auto mb-2" />
                      <div className="text-sm">Nessuna foto caricata</div>
                      <div className="text-xs mt-1">Mostra il salone, i lavori, l'ambiente</div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 gap-2">
                      {salone.galleria.map((foto, i) => {
                        const fotoUrl = typeof foto === "string" ? foto : foto.url;
                        const fotoY = typeof foto === "object" ? (foto.y ?? 50) : 50;
                        return (
                          <div
                            key={i}
                            className="relative aspect-square overflow-hidden border select-none"
                            style={{ borderColor: T.border, cursor: "ns-resize" }}
                            onMouseDown={(e) => {
                              const startY = e.clientY;
                              const startVal = fotoY;
                              const h = e.currentTarget.getBoundingClientRect().height;
                              const onMove = (ev) => {
                                const delta = ((ev.clientY - startY) / h) * 100 * 2;
                                setSalone(prev => ({
                                  ...prev,
                                  galleria: prev.galleria.map((f, idx) => {
                                    if (idx !== i) return f;
                                    const obj = typeof f === "string" ? { url: f, y: 50 } : { ...f };
                                    return { ...obj, y: Math.min(100, Math.max(0, Math.round(startVal - delta))) };
                                  })
                                }));
                              };
                              const onUp = () => { window.removeEventListener("mousemove", onMove); window.removeEventListener("mouseup", onUp); };
                              window.addEventListener("mousemove", onMove);
                              window.addEventListener("mouseup", onUp);
                            }}
                            onTouchStart={(e) => {
                              const startY = e.touches[0].clientY;
                              const startVal = fotoY;
                              const h = e.currentTarget.getBoundingClientRect().height;
                              const onMove = (ev) => {
                                ev.preventDefault();
                                const delta = ((ev.touches[0].clientY - startY) / h) * 100 * 2;
                                setSalone(prev => ({
                                  ...prev,
                                  galleria: prev.galleria.map((f, idx) => {
                                    if (idx !== i) return f;
                                    const obj = typeof f === "string" ? { url: f, y: 50 } : { ...f };
                                    return { ...obj, y: Math.min(100, Math.max(0, Math.round(startVal - delta))) };
                                  })
                                }));
                              };
                              const onEnd = () => { window.removeEventListener("touchmove", onMove); window.removeEventListener("touchend", onEnd); };
                              window.addEventListener("touchmove", onMove, { passive: false });
                              window.addEventListener("touchend", onEnd);
                            }}
                          >
                            <img
                              src={fotoUrl}
                              alt={`Foto ${i + 1}`}
                              className="w-full h-full object-cover pointer-events-none"
                              style={{ objectPosition: `center ${fotoY}%` }}
                              draggable={false}
                            />
                            <button
                              onClick={(e) => { e.stopPropagation(); setSalone({ ...salone, galleria: salone.galleria.filter((_, idx) => idx !== i) }); }}
                              className="absolute top-1 right-1 w-6 h-6 rounded-full flex items-center justify-center"
                              style={{ backgroundColor: "rgba(0,0,0,0.6)", color: "#fff" }}
                              title="Rimuovi"
                            >
                              <X className="w-3 h-3" />
                            </button>
                            <div className="absolute bottom-1 left-0 right-0 text-center pointer-events-none" style={{ color: "rgba(255,255,255,0.85)", textShadow: "0 1px 3px rgba(0,0,0,0.9)", fontSize: "10px" }}>↕</div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* SOCIAL */}
                <div className="mb-5">
                  <label className="text-xs tracking-widest" style={{ color: T.textMuted }}>LINK SOCIAL</label>
                  <div className="space-y-2 mt-2">
                    {[
                      { key: "instagram", label: "Instagram", placeholder: "https://instagram.com/tuosalone", svg: <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/></svg> },
                      { key: "facebook", label: "Facebook", placeholder: "https://facebook.com/tuosalone", svg: <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/></svg> },
                      { key: "tiktok", label: "TikTok", placeholder: "https://tiktok.com/@tuosalone", svg: <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M19.59 6.69a4.83 4.83 0 01-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 01-2.88 2.5 2.89 2.89 0 01-2.89-2.89 2.89 2.89 0 012.89-2.89c.28 0 .54.04.79.1V9.01a6.27 6.27 0 00-.79-.05 6.34 6.34 0 00-6.34 6.34 6.34 6.34 0 006.34 6.34 6.34 6.34 0 006.33-6.34V8.69a8.18 8.18 0 004.78 1.52V6.77a4.85 4.85 0 01-1.01-.08z"/></svg> },
                      { key: "sito", label: "Sito web", placeholder: "https://tuosito.it", svg: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg> },
                    ].map(s => (
                      <div key={s.key} className="flex items-center gap-2">
                        <span style={{ color: T.textMuted, flexShrink: 0 }}>{s.svg}</span>
                        <input
                          type="url"
                          value={salone.social?.[s.key] || ""}
                          onChange={(e) => setSalone({ ...salone, social: { ...salone.social, [s.key]: e.target.value } })}
                          placeholder={s.placeholder}
                          className="flex-1 p-2 border outline-none text-sm"
                          style={{ backgroundColor: T.bg, borderColor: T.border, color: T.text }}
                        />
                      </div>
                    ))}
                  </div>
                </div>

                {/* SUONO NOTIFICHE */}
                <div>
                  <div className="text-xs tracking-widest mb-3" style={{ color: T.textMuted, letterSpacing: "0.15em" }}>SUONO NOTIFICHE</div>
                  <div className="grid grid-cols-5 gap-2">
                    {SUONI.map(s => {
                      const Icona = s.Icon;
                      const attivo = salone.suonoNotifica === s.id;
                      return (
                        <button
                          key={s.id}
                          onClick={async () => {
                            setSalone({ ...salone, suonoNotifica: s.id });
                            await suonaCampanella(s.id);
                            if (salone.dbId) {
                              await supabase.from("saloni").update({ suono_notifica: s.id }).eq("id", salone.dbId);
                            }
                          }}
                          className="flex flex-col items-center gap-2 py-3 border transition"
                          style={{
                            borderColor: attivo ? T.accent : T.border,
                            borderWidth: attivo ? 2 : 1,
                            backgroundColor: attivo ? T.accentSoft : T.card,
                            borderRadius: 10,
                          }}
                        >
                          <Icona className="w-4 h-4" style={{ color: attivo ? T.accent : T.textMuted }} />
                          <span style={{ fontSize: 11, color: attivo ? T.accent : T.textMuted }}>{s.label}</span>
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-xs mt-2" style={{ color: T.textMuted }}>Clicca per ascoltare l'anteprima · salvato automaticamente</p>
                </div>

                {/* INTERRUTTORI VISIBILITÀ */}
                <div>
                  <div className="text-xs tracking-widest mb-3" style={{ color: T.textMuted, letterSpacing: "0.15em" }}>COSA MOSTRARE AL CLIENTE</div>
                  <div className="space-y-1">
                    {[
                      { key: "mostraRecensioni", lbl: "Recensioni e valutazioni", sub: `Media ${mediaStelle} · ${recensioni.length} recensioni` },
                      { key: "mostraMappa", lbl: "Mappa e indirizzo", sub: salone.indirizzo },
                      { key: "mostraOrari", lbl: "Orari di apertura", sub: "Tutti i giorni della settimana" },
                      { key: "mostraGalleria", lbl: "Galleria foto", sub: `${salone.galleria.length} foto caricate` },
                      { key: "mostraSocial", lbl: "Link social", sub: "Camera, TikTok, Globe, sito" },
                    ].map(t => (
                      <label key={t.key} className="flex items-center justify-between cursor-pointer py-2">
                        <div className="flex-1 pr-3">
                          <div className="text-sm">{t.lbl}</div>
                          <div className="text-xs mt-0.5" style={{ color: T.textMuted }}>{t.sub}</div>
                        </div>
                        <button
                          onClick={() => setSalone({ ...salone, [t.key]: !salone[t.key] })}
                          className="w-10 h-6 rounded-full relative transition flex-shrink-0"
                          style={{ backgroundColor: salone[t.key] ? T.accent : T.border }}
                        >
                          <div className="w-4 h-4 bg-white rounded-full absolute top-1 transition" style={{ left: salone[t.key] ? "calc(100% - 20px)" : "4px" }} />
                        </button>
                      </label>
                    ))}
                  </div>
                </div>

                {/* BOTTONE SALVA VETRINA */}
                <button
                  onClick={async () => {
                    const { data: { session: sess } } = await supabase.auth.getSession();
                    if (!sess) return;
                    setSalvataggioVetrinaStato("salvataggio");
                    const vetrinaPayload = {
                      descrizione: salone.descrizione,
                      email: salone.email,
                      logo: salone.logo,
                      copertina: salone.copertina,
                      copertina_y: salone.copertina_y,
                      galleria: salone.galleria,
                      social: salone.social,
                      mostra_recensioni: salone.mostraRecensioni,
                      mostra_mappa: salone.mostraMappa,
                      mostra_orari: salone.mostraOrari,
                      mostra_galleria: salone.mostraGalleria,
                      mostra_social: salone.mostraSocial,
                    };
                    const { error } = salone.dbId
                      ? await supabase.from("saloni").update(vetrinaPayload).eq("id", salone.dbId)
                      : await supabase.from("saloni").insert({ ...vetrinaPayload, user_id: sess.user.id, nome: salone.nome, slug: salone.slug || "salone" }).select().single();
                    setSalvataggioVetrinaStato(error ? "errore" : "ok");
                    setTimeout(() => setSalvataggioVetrinaStato(null), 3000);
                  }}
                  disabled={salvataggioVetrinaStato === "salvataggio"}
                  className="text-sm tracking-widest"
                  style={{
                    ...SALVA_PILLOLA,
                    backgroundColor: salvataggioVetrinaStato === "ok" ? "#27ae60" : T.accent,
                    color: "#fff",
                    border: "none",
                    cursor: salvataggioVetrinaStato === "salvataggio" ? "wait" : "pointer",
                    letterSpacing: "0.15em",
                    opacity: salvataggioVetrinaStato === "salvataggio" ? 0.7 : 1,
                  }}
                >
                  {salvataggioVetrinaStato === "salvataggio" ? "SALVATAGGIO..." : salvataggioVetrinaStato === "ok" ? "✓ SALVATO" : salvataggioVetrinaStato === "errore" ? "ERRORE — RIPROVA" : "SALVA VETRINA"}
                </button>
              </div>

              <div className="p-6 border" style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, boxShadow: "0 2px 8px rgba(108,92,231,.08)" }}>
                <h3 className="text-sm tracking-widest mb-4" style={{ color: T.textSoft, letterSpacing: "0.15em" }}>ORARI DI APERTURA</h3>
                <div className="space-y-2">
                  {["lun","mar","mer","gio","ven","sab","dom"].map((giorno) => {
                    const orario = (salone.orari && salone.orari[giorno]) || "Chiuso";
                    return (
                      <div key={giorno} className="flex items-center gap-3">
                        <div className="w-16 text-sm capitalize">{giorno}</div>
                        <input
                          type="text"
                          value={orario}
                          onChange={(e) => setSalone({ ...salone, orari: { ...salone.orari, [giorno]: e.target.value } })}
                          className="flex-1 p-2 border outline-none text-sm"
                          style={{ backgroundColor: T.bg, borderColor: T.border, color: T.text }}
                        />
                      </div>
                    );
                  })}
                  <SalvaBottone
                    onClick={async () => {
                      if (!salone.dbId) throw new Error("dbId mancante");
                      await supabase.from("saloni").update({ orari: salone.orari }).eq("id", salone.dbId);
                    }}
                    label="SALVA ORARI"
                    T={T}
                  />
                </div>

                {/* APERTURE STRAORDINARIE — date singole in cui il salone apre anche se di solito è chiuso */}
                <div style={{ borderTop: `0.5px solid ${T.border}`, margin: "20px 0 16px" }} />
                <h4 className="text-xs tracking-widest mb-1" style={{ color: T.textSoft, letterSpacing: "0.15em" }}>APERTURE STRAORDINARIE</h4>
                <p className="text-xs mb-4" style={{ color: T.textMuted }}>Apri un giorno in cui di solito sei chiuso, o cambia gli orari di una data precisa. Scrivi gli orari come nella tabella sopra (es. 08:00-12:00 15:00-20:00 se chiudi a pranzo). Vale solo per le date che aggiungi e si disattiva da solo dopo quel giorno.</p>
                {(() => {
                  const dOggi = new Date();
                  const oggiStr = `${dOggi.getFullYear()}-${String(dOggi.getMonth() + 1).padStart(2, "0")}-${String(dOggi.getDate()).padStart(2, "0")}`;
                  const attive = (salone.apertureStraordinarie || []).filter(a => a.giorno >= oggiStr).sort((a, b) => a.giorno.localeCompare(b.giorno));
                  const fmtGiorno = (g) => {
                    const d = new Date(g + "T00:00:00");
                    const gs = ["Dom", "Lun", "Mar", "Mer", "Gio", "Ven", "Sab"][d.getDay()];
                    return `${gs} ${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
                  };
                  const nuovaA = salone._nuovaApertura || {};
                  const setNuovaA = (v) => setSalone({ ...salone, _nuovaApertura: v, _aperturaErr: "" });
                  return (
                    <>
                      {attive.length > 0 && (
                        <div className="mb-4">
                          {attive.map((a) => (
                            <div key={a.id} className="flex items-center gap-3 p-3 mb-2" style={{ backgroundColor: T.bg, border: `0.5px solid ${T.border}` }}>
                              <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: T.accent }} />
                              <div className="flex-1 text-sm">{fmtGiorno(a.giorno)} · {a.orario || `${a.dalle}-${a.alle}`}</div>
                              <button onClick={async () => {
                                const nuove = (salone.apertureStraordinarie || []).filter(x => x.id !== a.id);
                                if (salone.dbId) {
                                  const { error } = await supabase.from("saloni").update({ aperture_straordinarie: nuove }).eq("id", salone.dbId);
                                  if (error) { setSalone({ ...salone, _aperturaErr: "Non è stato possibile rimuovere la data. Riprova." }); return; }
                                }
                                setSalone({ ...salone, apertureStraordinarie: nuove, _aperturaErr: "" });
                              }} style={{ color: T.textMuted, background: "none", border: "none", cursor: "pointer", fontSize: 18, lineHeight: 1 }}>×</button>
                            </div>
                          ))}
                        </div>
                      )}
                      <div className="text-xs mb-2" style={{ color: T.textMuted }}>Aggiungi apertura</div>
                      <div className="flex gap-3 flex-wrap items-end">
                        <div>
                          <div className="text-xs mb-1" style={{ color: T.textMuted }}>Giorno</div>
                          <input type="date" value={nuovaA.giorno || ""} min={oggiStr}
                            onChange={(e) => setNuovaA({ ...nuovaA, giorno: e.target.value })}
                            className="p-2 border outline-none text-sm"
                            style={{ backgroundColor: T.bg, borderColor: T.border, color: T.text }} />
                        </div>
                        <div className="flex-1" style={{ minWidth: 200 }}>
                          <div className="text-xs mb-1" style={{ color: T.textMuted }}>Orari</div>
                          <input type="text" value={nuovaA.orario || ""} placeholder="es. 08:00-12:00 15:00-20:00"
                            onChange={(e) => setNuovaA({ ...nuovaA, orario: e.target.value })}
                            className="w-full p-2 border outline-none text-sm"
                            style={{ backgroundColor: T.bg, borderColor: T.border, color: T.text }} />
                        </div>
                        <button onClick={async () => {
                          if (!nuovaA.giorno || !(nuovaA.orario || "").trim()) { setSalone({ ...salone, _aperturaErr: "Compila il giorno e gli orari." }); return; }
                          if (nuovaA.giorno < oggiStr) { setSalone({ ...salone, _aperturaErr: "Scegli una data da oggi in avanti." }); return; }
                          const fasce = nuovaA.orario.trim().replace(/\s*[-–]\s*/g, "-").replace(/(\d)\.(\d{2})/g, "$1:$2").split(/\s+/);
                          const fasceOk = fasce.every((f) => {
                            const m = f.match(/^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})$/);
                            if (!m) return false;
                            const [hI, mI, hF, mF] = m.slice(1).map(Number);
                            return hI < 24 && hF < 24 && mI < 60 && mF < 60 && hI * 60 + mI < hF * 60 + mF;
                          });
                          if (!fasceOk) { setSalone({ ...salone, _aperturaErr: "Orari non validi. Usa il formato 09:00-13:00, oppure 08:00-12:00 15:00-20:00 con la pausa pranzo." }); return; }
                          const orarioPulito = fasce.map((f) => f.replace(/\b(\d):/g, "0$1:")).join(" ");
                          const nuove = [...(salone.apertureStraordinarie || []).filter(x => x.giorno !== nuovaA.giorno), { id: Date.now(), giorno: nuovaA.giorno, orario: orarioPulito }];
                          if (salone.dbId) {
                            const { error } = await supabase.from("saloni").update({ aperture_straordinarie: nuove }).eq("id", salone.dbId);
                            if (error) { setSalone({ ...salone, _aperturaErr: "Non è stato possibile salvare la data. Riprova." }); return; }
                          }
                          setSalone({ ...salone, apertureStraordinarie: nuove, _nuovaApertura: {}, _aperturaErr: "" });
                        }} className="p-2 px-4 text-sm" style={{ backgroundColor: T.accent, color: "#fff", border: "none", cursor: "pointer", borderRadius: 8 }}>
                          + Aggiungi
                        </button>
                      </div>
                      {salone._aperturaErr && <div className="text-xs mt-2" style={{ color: T.danger }}>{salone._aperturaErr}</div>}
                    </>
                  );
                })()}
              </div>


              <div className="p-6 border" style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, boxShadow: "0 2px 8px rgba(108,92,231,.08)" }}>
                <h3 className="text-sm tracking-widest mb-1" style={{ color: T.textSoft, letterSpacing: "0.15em" }}>NOTIFICHE EMAIL</h3>
                <p className="text-xs mb-4" style={{ color: T.textMuted }}>Tutte le comunicazioni al cliente avvengono via email</p>
                <div className="space-y-3">
                  {[
                    { lbl: "Email di conferma prenotazione", sub: "Inviata al cliente subito dopo la prenotazione", attivo: true },
                    { lbl: "Email promemoria 24h prima", sub: "Ricordo automatico il giorno prima dell'appuntamento", attivo: true },
                    { lbl: "Email in caso di cancellazione", sub: "Notifica al cliente se l'appuntamento viene annullato", attivo: true },
                    { lbl: "Notifica nuova prenotazione al salone", sub: "Avviso email quando arriva una nuova prenotazione", attivo: true },
                  ].map((n, i) => (
                    <label key={i} className="flex items-center justify-between cursor-pointer py-2">
                      <div className="flex-1 pr-3">
                        <div className="text-sm">{n.lbl}</div>
                        <div className="text-xs mt-0.5" style={{ color: T.textMuted }}>{n.sub}</div>
                      </div>
                      <div className="w-10 h-6 rounded-full relative transition flex-shrink-0" style={{ backgroundColor: n.attivo ? T.accent : T.border }}>
                        <div className="w-4 h-4 bg-white rounded-full absolute top-1 transition" style={{ left: n.attivo ? "calc(100% - 20px)" : "4px" }} />
                      </div>
                    </label>
                  ))}
                </div>
              </div>

              <div className="p-6 border" style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, boxShadow: "0 2px 8px rgba(108,92,231,.08)" }}>
                <h3 className="text-sm tracking-widest mb-1" style={{ color: T.textSoft, letterSpacing: "0.15em" }}>METODI DI PAGAMENTO</h3>
                <p className="text-xs mb-4" style={{ color: T.textMuted }}>Scegli come vuoi ricevere i pagamenti dai clienti</p>
                <div className="space-y-3">

                  {/* Paga in salone */}
                  <label className="flex items-center justify-between cursor-pointer py-2">
                    <div className="flex-1 pr-3">
                      <div className="text-sm">{tipoAttivita === "generico" ? "Paga di persona" : "Paga in salone"}</div>
                      <div className="text-xs mt-0.5" style={{ color: T.textMuted }}>
                        {tipoAttivita === "generico" ? "Il cliente paga al momento del servizio (contanti o POS)" : "Il cliente paga in salone al termine del servizio (contanti o POS)"}
                      </div>
                    </div>
                    <input type="checkbox" checked={metodiPagamento.inSalone} onChange={() => setMetodiPagamento({ ...metodiPagamento, inSalone: !metodiPagamento.inSalone })} className="sr-only" />
                    <div className="w-10 h-6 rounded-full relative transition flex-shrink-0" style={{ backgroundColor: metodiPagamento.inSalone ? T.accent : T.border }}>
                      <div className="w-4 h-4 bg-white rounded-full absolute top-1 transition" style={{ left: metodiPagamento.inSalone ? "calc(100% - 20px)" : "4px" }} />
                    </div>
                  </label>

                  {/* Bonifico bancario */}
                  <label className="flex items-center justify-between cursor-pointer py-2 border-t" style={{ borderColor: T.border }}>
                    <div className="flex-1 pr-3">
                      <div className="text-sm">Bonifico bancario</div>
                      <div className="text-xs mt-0.5" style={{ color: T.textMuted }}>Il cliente riceve IBAN e intestatario nell'email di conferma</div>
                    </div>
                    <input type="checkbox" checked={metodiPagamento.bonifico} onChange={() => setMetodiPagamento({ ...metodiPagamento, bonifico: !metodiPagamento.bonifico })} className="sr-only" />
                    <div className="w-10 h-6 rounded-full relative transition flex-shrink-0" style={{ backgroundColor: metodiPagamento.bonifico ? T.accent : T.border }}>
                      <div className="w-4 h-4 bg-white rounded-full absolute top-1 transition" style={{ left: metodiPagamento.bonifico ? "calc(100% - 20px)" : "4px" }} />
                    </div>
                  </label>

                  {/* Campi IBAN — visibili solo se bonifico è attivo */}
                  {metodiPagamento.bonifico && (
                    <div className="space-y-3 pt-3 pb-1 px-4 border-l-2" style={{ borderColor: T.accent }}>
                      <div>
                        <label className="text-xs tracking-widest" style={{ color: T.textMuted }}>INTESTATARIO DEL CONTO *</label>
                        <input
                          type="text"
                          value={metodiPagamento.intestatario}
                          onChange={(e) => setMetodiPagamento({ ...metodiPagamento, intestatario: e.target.value })}
                          className="w-full mt-2 p-3 border outline-none"
                          style={{ backgroundColor: T.bg, borderColor: T.border, color: T.text }}
                          placeholder="Nome e cognome o ragione sociale"
                        />
                      </div>
                      <div>
                        <label className="text-xs tracking-widest" style={{ color: T.textMuted }}>IBAN DEL CONTO *</label>
                        <input
                          type="text"
                          value={metodiPagamento.iban}
                          onChange={(e) => setMetodiPagamento({ ...metodiPagamento, iban: e.target.value.toUpperCase().replace(/\s/g, "").replace(/(.{4})/g, "$1 ").trim() })}
                          className="w-full mt-2 p-3 border outline-none font-mono"
                          style={{ backgroundColor: T.bg, borderColor: T.border, color: T.text }}
                          placeholder="IT60 X054 2811 1010 0000 0123 456"
                          maxLength={34}
                        />
                        <div className="text-xs mt-1" style={{ color: T.textMuted }}>Il cliente lo riceverà nell'email di conferma per effettuare il bonifico</div>
                      </div>
                    </div>
                  )}

                  {/* Stripe — pagamenti online con carta */}
                  <label className="flex items-center justify-between cursor-pointer py-2 border-t" style={{ borderColor: T.border }}>
                    <div className="flex-1 pr-3">
                      <div className="text-sm flex items-center gap-2">
                        Stripe
                        <span className="text-xs px-2 py-0.5 rounded font-bold" style={{ backgroundColor: "#635bff", color: "#fff" }}>ONLINE</span>
                      </div>
                      <div className="text-xs mt-0.5" style={{ color: T.textMuted }}>Il cliente paga con carta direttamente alla prenotazione</div>
                    </div>
                    <input type="checkbox" checked={metodiPagamento.stripe} onChange={() => setMetodiPagamento({ ...metodiPagamento, stripe: !metodiPagamento.stripe })} className="sr-only" />
                    <div className="w-10 h-6 rounded-full relative transition flex-shrink-0" style={{ backgroundColor: metodiPagamento.stripe ? T.accent : T.border }}>
                      <div className="w-4 h-4 bg-white rounded-full absolute top-1 transition" style={{ left: metodiPagamento.stripe ? "calc(100% - 20px)" : "4px" }} />
                    </div>
                  </label>

                  {/* Chiavi Stripe — visibili solo se Stripe è attivo */}
                  {metodiPagamento.stripe && (
                    <div className="space-y-4 pt-3 pb-1 px-4 border-l-2" style={{ borderColor: "#635bff" }}>
                      {/* Istruzioni */}
                      <div className="text-xs p-3 rounded" style={{ backgroundColor: T.accentSoft, color: T.accent }}>
                        <div className="font-semibold mb-1">Come collegare il tuo Stripe:</div>
                        <ol className="list-decimal pl-4 space-y-1" style={{ color: T.textSoft }}>
                          <li>Vai su <a href="https://dashboard.stripe.com/apikeys" target="_blank" rel="noopener noreferrer" style={{ color: "#635bff", textDecoration: "underline" }}>dashboard.stripe.com/apikeys</a></li>
                          <li>Copia la <strong>Chiave pubblica</strong> (inizia con pk_)</li>
                          <li>Copia la <strong>Chiave segreta</strong> (inizia con sk_)</li>
                          <li>Incollale qui sotto e salva</li>
                        </ol>
                      </div>
                      <div>
                        <label className="text-xs tracking-widest" style={{ color: T.textMuted }}>CHIAVE PUBBLICA (pk_live_... o pk_test_...) *</label>
                        <input
                          type="text"
                          value={metodiPagamento.stripe_pk}
                          onChange={(e) => setMetodiPagamento({ ...metodiPagamento, stripe_pk: e.target.value.trim() })}
                          className="w-full mt-2 p-3 border outline-none font-mono text-xs"
                          style={{ backgroundColor: T.bg, borderColor: T.border, color: T.text }}
                          placeholder="pk_live_xxxxxxxxxxxxxxxxxxxxxx"
                          spellCheck={false}
                          autoComplete="off"
                        />
                      </div>
                      <div>
                        <label className="text-xs tracking-widest" style={{ color: T.textMuted }}>CHIAVE SEGRETA (sk_live_... o sk_test_...) *</label>
                        <input
                          type="text"
                          name="prenoty-stripe-secret"
                          value={metodiPagamento.stripe_sk}
                          onChange={(e) => setMetodiPagamento({ ...metodiPagamento, stripe_sk: e.target.value.trim() })}
                          className="w-full mt-2 p-3 border outline-none font-mono text-xs"
                          style={{ backgroundColor: T.bg, borderColor: T.border, color: T.text, WebkitTextSecurity: "disc" }}
                          placeholder="sk_live_xxxxxxxxxxxxxxxxxxxxxx"
                          spellCheck={false}
                          autoComplete="off"
                          data-lpignore="true"
                          data-1p-ignore="true"
                        />
                        <div className="text-xs mt-1" style={{ color: T.textMuted }}>Tenuta al sicuro sui nostri server — non viene mai mostrata ai clienti</div>
                      </div>
                    </div>
                  )}
                </div>

                <SalvaBottone
                  onClick={async () => {
                    if (!salone.dbId) throw new Error("dbId mancante");
                    if (metodiPagamento.bonifico && (!metodiPagamento.iban || !metodiPagamento.intestatario)) {
                      throw new Error("Inserisci IBAN e intestatario per abilitare il bonifico");
                    }
                    if (metodiPagamento.stripe && (!metodiPagamento.stripe_pk || !metodiPagamento.stripe_sk)) {
                      throw new Error("Inserisci entrambe le chiavi Stripe per abilitare i pagamenti online");
                    }
                    if (metodiPagamento.stripe && (!metodiPagamento.stripe_pk.startsWith("pk_") || !metodiPagamento.stripe_sk.startsWith("sk_"))) {
                      throw new Error("Le chiavi Stripe non sembrano valide — controlla che inizino con pk_ e sk_");
                    }
                    // La chiave segreta va nella tabella protetta; il resto resta pubblico (serve alla pagina clienti)
                    const { stripe_sk: chiaveSegreta, ...metodiPubblici } = metodiPagamento;
                    const segretiOk = await salvaSegreti(salone.dbId, { stripe_sk: chiaveSegreta || null });
                    await supabase.from("saloni").update({ metodi_pagamento: segretiOk ? metodiPubblici : metodiPagamento }).eq("id", salone.dbId);
                  }}
                  label="SALVA METODI"
                  T={T}
                />
              </div>

              {/* PIANO PRENOTY */}
              <div className="p-6 border" style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, boxShadow: "0 2px 8px rgba(108,92,231,.08)" }}>
                <h3 className="text-sm tracking-widest mb-1 flex items-center gap-2" style={{ color: T.textSoft, letterSpacing: "0.15em" }}>
                  <CreditCard className="w-4 h-4" /> PIANO PRENOTY
                </h3>
                <p className="text-xs mb-4" style={{ color: T.textMuted }}>Attiva il tuo accesso completo a Prenoty</p>

                {salone.abbonamentoAttivo ? (
                  <div className="p-4 border flex items-center gap-3" style={{ backgroundColor: T.accentSoft, borderColor: T.accent, borderRadius: 10 }}>
                    <CheckCircle className="w-5 h-5 flex-shrink-0" style={{ color: T.accent }} />
                    <div>
                      <div className="text-sm font-medium" style={{ color: T.accent }}>Piano attivo ✓</div>
                      <div className="text-xs mt-0.5" style={{ color: T.textMuted }}>Accesso completo — pagamento unico effettuato</div>
                    </div>
                  </div>
                ) : salone.pianoSpeciale ? (() => {
                  // Uso gratuito concesso dall'admin: a vita oppure fino a una data
                  const aVita = salone.pianoSpeciale === "lifetime" || !salone.provaScadeIl;
                  const fino = !aVita ? new Date(salone.provaScadeIl) : null;
                  const giorni = fino ? Math.ceil((fino - new Date()) / 86400000) : null;
                  const inScadenza = !aVita && giorni <= 30;
                  const dataTesto = fino ? fino.toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : "";
                  const colore = inScadenza ? "#8a5a00" : T.accent;
                  return (
                    <div>
                      <div className="p-4 border flex items-center gap-3" style={{ backgroundColor: inScadenza ? "#fff8e1" : T.accentSoft, borderColor: inScadenza ? "#e0b400" : T.accent, borderRadius: 10 }}>
                        {inScadenza ? <Clock className="w-5 h-5 flex-shrink-0" style={{ color: colore }} /> : <Gift className="w-5 h-5 flex-shrink-0" style={{ color: colore }} />}
                        <div>
                          <div className="text-sm font-medium" style={{ color: colore }}>{inScadenza ? "Uso gratuito in scadenza" : "Uso gratuito ✓"}</div>
                          <div className="text-xs mt-0.5" style={{ color: T.textMuted }}>
                            {aVita
                              ? "Accesso completo — gratis a vita"
                              : inScadenza
                                ? (giorni > 0 ? `Gratis fino al ${dataTesto} — ${giorni === 1 ? "resta 1 giorno" : `restano ${giorni} giorni`}` : `Gratis fino al ${dataTesto} — scaduto`)
                                : `Accesso completo — gratis fino al ${dataTesto}`}
                          </div>
                        </div>
                      </div>
                      {inScadenza && (
                        <button
                          onClick={async () => {
                            try {
                              const res = await fetch("/api/create-checkout-session", {
                                method: "POST",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ saloneId: salone.dbId, email: salone.email, nomeNegozio: salone.nome }),
                              });
                              const data = await res.json();
                              if (data.url) window.location.href = data.url;
                              else alert("Errore: " + (data.error || "risposta non valida"));
                            } catch (err) {
                              alert("Errore di rete: " + err.message);
                            }
                          }}
                          className="w-full py-3 text-sm tracking-widest mt-3"
                          style={{ backgroundColor: T.accent, color: "#fff", border: "none", letterSpacing: "0.15em", borderRadius: 8, cursor: "pointer" }}
                        >
                          ACQUISTA ORA — €299
                        </button>
                      )}
                    </div>
                  );
                })() : (
                  <div className="space-y-4">
                    <div className="p-4 border" style={{ backgroundColor: T.bg, borderColor: T.border, borderRadius: 10 }}>
                      <div className="flex items-baseline gap-2 mb-1">
                        <span className="text-3xl font-bold" style={{ color: T.text }}>€299</span>
                        <span className="text-sm" style={{ color: T.textMuted }}>pagamento unico</span>
                      </div>
                      <p className="text-xs mb-3" style={{ color: T.textMuted }}>Accesso completo alla piattaforma, senza canoni mensili</p>
                      <ul className="space-y-1 mt-3">
                        {["Prenotazioni illimitate","Link personalizzato","Notifiche in tempo reale","Report mensili","Supporto prioritario"].map(f => (
                          <li key={f} className="text-xs flex items-center gap-2" style={{ color: T.textSoft }}>
                            <CheckCircle className="w-3 h-3 flex-shrink-0" style={{ color: T.accent }} /> {f}
                          </li>
                        ))}
                      </ul>
                    </div>
                    <button
                      onClick={async () => {
                        try {
                          const res = await fetch("/api/create-checkout-session", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ saloneId: salone.dbId, email: salone.email, nomeNegozio: salone.nome }),
                          });
                          const data = await res.json();
                          if (data.url) window.location.href = data.url;
                          else alert("Errore: " + (data.error || "risposta non valida"));
                        } catch (err) {
                          alert("Errore di rete: " + err.message);
                        }
                      }}
                      className="w-full py-3 text-sm tracking-widest"
                      style={{ backgroundColor: T.accent, color: "#fff", border: "none", letterSpacing: "0.15em", borderRadius: 8, cursor: "pointer" }}
                    >
                      ACQUISTA ORA — €299
                    </button>
                  </div>
                )}
              </div>

              {/* SICUREZZA */}
              <div className="p-6 border" style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, boxShadow: "0 2px 8px rgba(108,92,231,.08)" }}>
                <h3 className="text-sm tracking-widest mb-1" style={{ color: T.textSoft, letterSpacing: "0.15em" }}>SICUREZZA</h3>
                <p className="text-xs mb-4" style={{ color: T.textMuted }}>Cambia la password del tuo account</p>
                <CambioPassword T={T} />
              </div>

            </div>
          )}
        </main>
      </div>

      {/* MODAL DETTAGLIO */}
      {dettaglio && (
        <div className="fixed inset-0 bg-black/50 z-20 flex items-end md:items-center justify-center p-0 md:p-6">
          <div className="w-full md:max-w-lg md:border md:rounded-2xl flex flex-col" style={{ backgroundColor: tema === "chiaro" ? "#f3f3f6" : T.bg, borderColor: T.border, boxShadow: "0 8px 28px rgba(60,50,140,.2)", maxHeight: "92dvh", overflowY: "auto", WebkitOverflowScrolling: "touch" }} onClick={(e) => e.stopPropagation()}>
            <div className="p-6 border-b" style={{ backgroundColor: T.card, borderColor: T.border }}>
              <div className="flex items-start justify-between mb-4">
                <div>
                  <div className="text-xs tracking-widest mb-1" style={{ color: T.textMuted, letterSpacing: "0.15em" }}>DETTAGLIO APPUNTAMENTO</div>
                  <h3 className="text-2xl">{dettaglio.cliente}</h3>
                </div>
                <button onClick={() => { setDettaglio(null); setDetEditMode(false); }} className="text-2xl leading-none" style={{ color: T.textMuted }}>×</button>
              </div>
              <div className="flex items-center gap-2 text-sm" style={{ color: T.textSoft }}>
                <Phone className="w-4 h-4" />
                <a href={`tel:${dettaglio.tel}`} className="hover:underline">{dettaglio.tel}</a>
              </div>
            </div>

            <div className="m-4 p-5 space-y-4" style={{ background: T.card, border: `1px solid ${tema === "chiaro" ? "#e6e4ef" : T.border}`, borderRadius: 12 }}>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <div className="text-xs tracking-widest mb-1" style={{ color: T.textMuted }}>DATA</div>
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4" style={{ color: T.textMuted }} />
                    {fmtData(dettaglio.data)}
                  </div>
                </div>
                <div>
                  <div className="text-xs tracking-widest mb-1" style={{ color: T.textMuted }}>ORARIO</div>
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4" style={{ color: T.textMuted }} />
                    {dettaglio.ora} ({dettaglio.durata}m)
                  </div>
                </div>
              </div>
              {dettaglio.creatoIl && (
                <div>
                  <div className="text-xs tracking-widest mb-1" style={{ color: T.textMuted }}>PRENOTATO IL</div>
                  <div className="flex items-center gap-2 text-sm" style={{ color: T.textSoft }}>
                    <Clock className="w-4 h-4" style={{ color: T.textMuted }} />
                    {(() => {
                      // Supabase restituisce created_at senza 'Z' → forziamo UTC
                      const raw = dettaglio.creatoIl.replace(" ", "T");
                      const d = new Date(raw.endsWith("Z") || raw.includes("+") ? raw : raw + "Z");
                      const giorni = ["Dom","Lun","Mar","Mer","Gio","Ven","Sab"];
                      const mesi = ["Gen","Feb","Mar","Apr","Mag","Giu","Lug","Ago","Set","Ott","Nov","Dic"];
                      return `${giorni[d.getDay()]} ${d.getDate()} ${mesi[d.getMonth()]} alle ${d.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}`;
                    })()}
                  </div>
                </div>
              )}
              {detEditMode ? (
                <div className="space-y-3">
                  <div className="text-xs tracking-widest" style={{ color: T.textMuted }}>SERVIZI</div>
                  <div className="space-y-1">
                    {detEditServizi.map((nome, i) => {
                      const s = servizi.find(sv => sv.nome?.trim().toLowerCase() === nome.toLowerCase());
                      return (
                        <div key={i} className="flex items-center justify-between py-1.5 px-2 rounded-lg" style={{ background: T.card, border: `1px solid ${T.border}` }}>
                          <span className="text-sm">{nome}</span>
                          <div className="flex items-center gap-3">
                            <span className="text-sm" style={{ color: T.textMuted }}>€{s?.prezzo ?? 0}</span>
                            <button onClick={() => setDetEditServizi(prev => prev.filter((_, j) => j !== i))} className="text-lg leading-none" style={{ color: T.danger }}>×</button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <div>
                    <div className="text-xs tracking-widest mb-1" style={{ color: T.textMuted }}>AGGIUNGI SERVIZIO</div>
                    <select
                      className="w-full text-sm px-3 py-2 rounded-lg"
                      style={{ background: T.card, border: `1px solid ${T.border}`, color: T.text }}
                      value=""
                      onChange={e => { if (e.target.value) setDetEditServizi(prev => [...prev, e.target.value]); }}
                    >
                      <option value="">Seleziona servizio...</option>
                      {servizi.filter(s => !detEditServizi.includes(s.nome?.trim())).map(s => (
                        <option key={s.id} value={s.nome?.trim()}>{s.nome} — €{s.prezzo}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <div className="text-xs tracking-widest mb-1" style={{ color: T.textMuted }}>EXTRA</div>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        min="0"
                        className="text-sm px-3 py-2 rounded-lg"
                        style={{ background: T.card, border: `1px solid ${T.border}`, color: T.text, width: 80, flexShrink: 0 }}
                        value={detEditPrezzoExtra}
                        onChange={e => setDetEditPrezzoExtra(e.target.value)}
                        placeholder="€"
                      />
                      <input
                        type="text"
                        className="flex-1 text-sm px-3 py-2 rounded-lg"
                        style={{ background: T.card, border: `1px solid ${T.border}`, color: T.text }}
                        value={detEditDescExtra}
                        onChange={e => setDetEditDescExtra(e.target.value)}
                        placeholder="Es. shampoo venduto, sfumatura..."
                      />
                    </div>
                    <div className="text-xs mt-1" style={{ color: T.textMuted }}>Appare anche nel report mensile</div>
                  </div>
                  <div>
                    <div className="text-xs tracking-widest mb-1" style={{ color: T.textMuted }}>NOTE INTERNE</div>
                    <textarea
                      className="w-full text-sm px-3 py-2 rounded-lg resize-none"
                      style={{ background: T.card, border: `1px solid ${T.border}`, color: T.text, minHeight: 56 }}
                      value={detEditNote}
                      onChange={e => setDetEditNote(e.target.value)}
                      placeholder="Es. ha aggiunto sfumatura in salone..."
                    />
                  </div>
                  <div className="flex justify-between items-center pt-2 border-t" style={{ borderColor: T.border }}>
                    <span className="text-xs tracking-widest" style={{ color: T.textMuted }}>TOTALE</span>
                    <span className="text-2xl" style={{ color: T.accent }}>
                      €{detEditServizi.reduce((acc, nome) => {
                        const s = servizi.find(sv => sv.nome?.trim().toLowerCase() === nome.toLowerCase());
                        return acc + (s?.prezzo || 0);
                      }, 0) + Number(detEditPrezzoExtra || 0)}
                    </span>
                  </div>
                </div>
              ) : (
              <div>
                <div className="text-xs tracking-widest mb-1" style={{ color: T.textMuted }}>SERVIZIO</div>
                <div className="flex items-center gap-2">
                  <Scissors className="w-4 h-4" style={{ color: T.textMuted }} />
                  {dettaglio.servizio}
                </div>
              </div>
              )}
              <div>
                <div className="text-xs tracking-widest mb-1" style={{ color: T.textMuted }}>OPERATORE</div>
                <div className="flex items-center gap-2">
                  {(() => {
                    const op = staffDi(dettaglio.staffId);
                    if (op) return (
                      <><div className="w-4 h-4 rounded-full" style={{ backgroundColor: op.colore }} /><span>{op.nome}</span></>
                    );
                    return <span style={{ color: T.textMuted }}>Chiunque disponibile</span>;
                  })()}
                </div>
              </div>
              {dettaglio.note && (
                <div>
                  <div className="text-xs tracking-widest mb-1" style={{ color: T.textMuted }}>NOTE</div>
                  <div className="italic text-sm" style={{ color: T.textSoft }}>{dettaglio.note}</div>
                </div>
              )}
              {dettaglio.extraDescrizione && (
                <div className="px-3 py-2 rounded-lg text-sm flex justify-between items-center" style={{ background: T.accentBg || "rgba(99,91,255,0.08)", color: T.accent }}>
                  <span><span className="font-medium">Extra:</span> {dettaglio.extraDescrizione}</span>
                  {dettaglio.extraImporto > 0 && <span className="font-medium">+€{dettaglio.extraImporto}</span>}
                </div>
              )}
              <div className="pt-4 border-t flex justify-between items-start" style={{ borderColor: T.border }}>
                <div>
                  <div className="text-xs tracking-widest mb-1" style={{ color: T.textMuted }}>PAGAMENTO</div>
                  <div className="flex items-center gap-2">
                    {dettaglio.pagamento === "pagato" ? (
                      <><CheckCircle className="w-4 h-4" style={{ color: "#16a34a" }} /><span style={{ color: "#16a34a" }}>Pagato online</span></>
                    ) : dettaglio.metodoPagamento === "bonifico" ? (
                      <div>
                        {dettaglio.bonificoConfermato ? (
                          <div className="flex items-center gap-2">
                            <CheckCircle className="w-4 h-4" style={{ color: "#16a34a" }} />
                            <span style={{ color: "#16a34a", fontWeight: 600 }}>Bonifico ricevuto</span>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <CreditCard className="w-4 h-4" style={{ color: "#d97706" }} />
                            <span style={{ color: "#d97706", fontWeight: 600 }}>Bonifico bancario</span>
                          </div>
                        )}
                        {dettaglio.codiceBonifico && (
                          <div className="text-xs mt-1 font-mono font-bold tracking-wider" style={{ color: T.textMuted }}>
                            {dettaglio.codiceBonifico}
                          </div>
                        )}
                        <button
                          onClick={toggleBonificoConfermato}
                          disabled={salvandoBonifico}
                          className="mt-2 text-xs font-semibold px-3 py-1.5 rounded-md transition"
                          style={{
                            background: dettaglio.bonificoConfermato ? "transparent" : "#16a34a",
                            color: dettaglio.bonificoConfermato ? T.textMuted : "#fff",
                            border: dettaglio.bonificoConfermato ? `1px solid ${T.border}` : "none",
                            cursor: salvandoBonifico ? "wait" : "pointer",
                            opacity: salvandoBonifico ? 0.6 : 1,
                          }}
                        >
                          {salvandoBonifico ? "Salvo..." : dettaglio.bonificoConfermato ? "Annulla conferma" : "✓ Segna come ricevuto"}
                        </button>
                      </div>
                    ) : (
                      <><CreditCard className="w-4 h-4" style={{ color: T.textMuted }} /><span>Paga in salone</span></>
                    )}
                  </div>
                </div>
                <div className="text-3xl" style={{ color: T.accent }}>€{dettaglio.prezzo}</div>
              </div>
            </div>

            <div className="p-6 border-t flex gap-3" style={{ backgroundColor: T.card, borderColor: T.border }}>
              {detEditMode ? (
                <>
                  <button onClick={() => setDetEditMode(false)} className="flex-1 py-3 border rounded-lg tracking-widest text-sm transition" style={{ borderColor: T.borderStrong, color: T.textMuted, letterSpacing: "0.15em" }}>
                    ANNULLA
                  </button>
                  <button onClick={salvaModifica} disabled={detEditSaving} className="flex-1 py-3 rounded-lg tracking-widest text-sm text-white transition" style={{ backgroundColor: T.accent, letterSpacing: "0.15em", opacity: detEditSaving ? 0.6 : 1 }}>
                    {detEditSaving ? "SALVO..." : "SALVA"}
                  </button>
                </>
              ) : (
                <>
                  <a href={`tel:${dettaglio.tel}`} className="flex-1 py-3 border rounded-lg tracking-widest text-sm transition flex items-center justify-center gap-2" style={{ borderColor: T.borderStrong, color: T.text, letterSpacing: "0.15em" }}>
                    <Phone className="w-4 h-4" /> CHIAMA
                  </a>
                  <button onClick={apriModifica} className="flex-1 py-3 border rounded-lg tracking-widest text-sm transition flex items-center justify-center gap-2" style={{ borderColor: T.borderStrong, color: T.text, letterSpacing: "0.15em" }}>
                    <Scissors className="w-4 h-4" /> MODIFICA
                  </button>
                  <button onClick={() => cancella(dettaglio.id)} className="flex-1 py-3 rounded-lg tracking-widest text-sm text-white transition flex items-center justify-center gap-2" style={{ backgroundColor: "#e5484d", letterSpacing: "0.15em" }}>
                    <XCircle className="w-4 h-4" /> ANNULLA
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
      {/* PULSANTE WHATSAPP DI ASSISTENZA — fluttuante in basso a destra */}
      {/* MODAL CONFERMA ELIMINA SERVIZIO */}
      {confermaEliminaServizio && (
        <div onClick={() => setConfermaEliminaServizio(null)} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 10000, padding: 20 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 16, boxShadow: "0 8px 28px rgba(60,50,140,.2)", padding: "32px 28px", maxWidth: 440, width: "100%", fontFamily: "'DM Sans', 'Helvetica Neue', sans-serif", color: T.text }}>
            <h3 style={{ fontSize: 20, fontWeight: 400, margin: "0 0 12px" }}>Eliminare questo servizio?</h3>
            <p style={{ fontSize: 14, color: T.textSoft, lineHeight: 1.6, margin: "0 0 24px" }}>Le prenotazioni esistenti restano in agenda. I clienti non potranno più scegliere questo servizio.</p>
            <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
              <button onClick={() => setConfermaEliminaServizio(null)} style={{ padding: "11px 24px", borderRadius: 8, background: "transparent", border: `1px solid ${T.border}`, color: T.textSoft, fontFamily: "inherit", fontSize: 13, letterSpacing: "0.15em", cursor: "pointer" }}>ANNULLA</button>
              <button onClick={eseguiEliminaServizio} style={{ padding: "11px 24px", borderRadius: 8, background: "#e5484d", border: "none", color: "#fff", fontFamily: "inherit", fontSize: 13, letterSpacing: "0.15em", cursor: "pointer" }}>ELIMINA</button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL NUOVO CLIENTE */}
      {/* MODAL APPUNTAMENTO MANUALE */}
      {modalAppManuale && (
        <div
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", display: "flex", justifyContent: "center", zIndex: 10000 }}
          className="items-stretch md:items-center md:p-5"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full h-full md:h-auto md:max-w-md md:max-h-[90vh] md:rounded-2xl flex flex-col"
            style={{ background: T.card, border: `1px solid ${T.border}`, boxShadow: "0 8px 28px rgba(60,50,140,.2)", overflow: "hidden", color: T.text, fontFamily: "'DM Sans', 'Helvetica Neue', sans-serif" }}
          >
            {/* Header — sempre visibile */}
            <div className="flex-shrink-0 flex items-center justify-between px-5 py-4 border-b" style={{ borderColor: T.border, background: T.card, paddingTop: "max(16px, env(safe-area-inset-top))" }}>
              <div className="flex items-center gap-2">
                <h3 style={{ fontSize: 18, fontWeight: 700 }}>Nuovo appuntamento</h3>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ background: "#fff3cd", color: "#856404" }}>MANUALE</span>
              </div>
              <button onClick={() => setModalAppManuale(false)} className="w-8 h-8 rounded-full flex items-center justify-center" style={{ background: T.bg, color: T.textMuted, fontSize: 18 }}>✕</button>
            </div>

            {/* Body scrollabile */}
            <div className="flex-1 overflow-y-auto" style={{ WebkitOverflowScrolling: "touch", overscrollBehavior: "contain" }}>
            <div className="px-5 py-4">
              {/* Nome */}
              <div className="mb-4">
                <label className="block text-[11px] tracking-widest uppercase font-bold mb-2" style={{ color: T.textMuted }}>Nome cliente *</label>
                <input
                  value={nuovoApp.nome}
                  onChange={e => setNuovoApp({ ...nuovoApp, nome: e.target.value })}
                  placeholder="Es. Maria Bianchi"
                  className="w-full p-3 rounded-lg outline-none"
                  style={{ background: T.bg, border: `1px solid ${T.border}`, color: T.text, fontSize: 16 }}
                />
              </div>
              {/* Telefono */}
              <div className="mb-4">
                <label className="block text-[11px] tracking-widest uppercase font-bold mb-2" style={{ color: T.textMuted }}>Telefono *</label>
                <input
                  type="tel"
                  value={nuovoApp.tel}
                  onChange={e => setNuovoApp({ ...nuovoApp, tel: e.target.value })}
                  placeholder="Es. 333 123 4567"
                  className="w-full p-3 rounded-lg outline-none"
                  style={{ background: T.bg, border: `1px solid ${T.border}`, color: T.text, fontSize: 16 }}
                />
                <div className="text-[11px] mt-1.5" style={{ color: T.textMuted }}>Serve per collegare l'appuntamento alla scheda cliente</div>
              </div>
              {/* Email */}
              <div className="mb-4">
                <label className="block text-[11px] tracking-widest uppercase font-bold mb-2" style={{ color: T.textMuted }}>Email</label>
                <input
                  type="email"
                  value={nuovoApp.email}
                  onChange={e => setNuovoApp({ ...nuovoApp, email: e.target.value })}
                  placeholder="Facoltativo"
                  className="w-full p-3 rounded-lg outline-none"
                  style={{ background: T.bg, border: `1px solid ${T.border}`, color: T.text, fontSize: 16 }}
                />
              </div>
              {/* Servizi — selezione multipla */}
              <div className="mb-4">
                <label className="block text-[11px] tracking-widest uppercase font-bold mb-2" style={{ color: T.textMuted }}>Servizi * <span style={{ textTransform: "none", letterSpacing: 0, fontWeight: 400 }}>(puoi sceglierne più di uno)</span></label>
                <div className="rounded-lg overflow-hidden" style={{ border: `1px solid ${T.border}`, maxHeight: 200, overflowY: "auto", WebkitOverflowScrolling: "touch", overscrollBehavior: "contain" }}>
                  {servizi.map(s => {
                    const sel = nuovoApp.serviziIds.includes(s.id);
                    return (
                      <div
                        key={s.id}
                        onClick={() => toggleServizioApp(s.id)}
                        className="flex items-center gap-3 px-3 py-3 cursor-pointer"
                        style={{ background: sel ? T.accentSoft : T.bg, borderBottom: `1px solid ${T.border}` }}
                      >
                        <div className="w-5 h-5 rounded-md flex items-center justify-center flex-shrink-0" style={{ background: sel ? T.accent : "transparent", border: `1.5px solid ${sel ? T.accent : T.border}` }}>
                          {sel && <Check className="w-3.5 h-3.5" style={{ color: "#fff" }} />}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-medium" style={{ color: T.text }}>{s.nome}</div>
                          <div className="text-xs" style={{ color: T.textMuted }}>{s.durata} min</div>
                        </div>
                        <div className="text-sm font-semibold flex-shrink-0" style={{ color: T.accent }}>€{s.prezzo}</div>
                      </div>
                    );
                  })}
                </div>
                {nuovoApp.serviziIds.length > 0 && (() => {
                  const sel = servizi.filter(s => nuovoApp.serviziIds.includes(s.id));
                  const tot = sel.reduce((a, s) => a + (s.prezzo || 0), 0);
                  const dur = sel.reduce((a, s) => a + (s.durata || 0), 0);
                  return (
                    <div className="flex items-center justify-between mt-2 px-1 text-sm">
                      <span style={{ color: T.textMuted }}>{sel.length} {sel.length === 1 ? "servizio" : "servizi"} · {dur} min</span>
                      <span className="font-bold" style={{ color: T.accent }}>Totale €{tot}</span>
                    </div>
                  );
                })()}
              </div>
              {/* Data + Ora */}
              <div className="grid grid-cols-2 gap-3 mb-4">
                <div>
                  <label className="block text-[11px] tracking-widest uppercase font-bold mb-2" style={{ color: T.textMuted }}>Data *</label>
                  <input
                    type="date"
                    value={nuovoApp.data}
                    onChange={e => setNuovoApp({ ...nuovoApp, data: e.target.value, ora: "" })}
                    className="w-full p-3 rounded-lg outline-none"
                    style={{ background: T.bg, border: `1px solid ${T.border}`, color: T.text, fontSize: 16, textAlign: "left", WebkitAppearance: "none", appearance: "none", minHeight: 48 }}
                  />
                </div>
                <div>
                  <label className="block text-[11px] tracking-widest uppercase font-bold mb-2" style={{ color: T.textMuted }}>Ora *</label>
                  {(() => {
                    const slots = getSlotsApp();
                    if (slots.length === 0) {
                      return (
                        <div className="w-full p-3 rounded-lg text-sm flex items-center" style={{ background: T.bg, border: `1px solid ${T.border}`, color: T.textMuted, minHeight: 48 }}>
                          Chiuso questo giorno
                        </div>
                      );
                    }
                    return (
                      <select
                        value={nuovoApp.ora}
                        onChange={e => setNuovoApp({ ...nuovoApp, ora: e.target.value })}
                        className="w-full p-3 rounded-lg outline-none"
                        style={{ background: T.bg, border: `1px solid ${T.border}`, color: T.text, fontSize: 16, minHeight: 48 }}
                      >
                        <option value="">Scegli orario</option>
                        {slots.map(({ ora, disponibile }) => (
                          <option key={ora} value={ora} disabled={!disponibile}>
                            {ora}{disponibile ? "" : " — occupato"}
                          </option>
                        ))}
                      </select>
                    );
                  })()}
                </div>
              </div>
              {/* Operatore */}
              {staff.filter(s => s.id !== 0).length > 0 && (
                <div className="mb-4">
                  <label className="block text-[11px] tracking-widest uppercase font-bold mb-2" style={{ color: T.textMuted }}>Operatore</label>
                  <select
                    value={nuovoApp.staffId}
                    onChange={e => setNuovoApp({ ...nuovoApp, staffId: e.target.value })}
                    className="w-full p-3 rounded-lg outline-none"
                    style={{ background: T.bg, border: `1px solid ${T.border}`, color: T.text, fontSize: 16 }}
                  >
                    <option value="">Chiunque</option>
                    {staff.filter(s => s.id !== 0).map(s => (
                      <option key={s.id} value={s.id}>{s.nome}{s.ruolo ? ` — ${s.ruolo}` : ""}</option>
                    ))}
                  </select>
                </div>
              )}
              {/* Note */}
              <div className="mb-2">
                <label className="block text-[11px] tracking-widest uppercase font-bold mb-2" style={{ color: T.textMuted }}>Note</label>
                <textarea
                  value={nuovoApp.note}
                  onChange={e => setNuovoApp({ ...nuovoApp, note: e.target.value })}
                  rows={2}
                  placeholder="Es. cliente abituale, preferenze..."
                  className="w-full p-3 rounded-lg outline-none resize-none"
                  style={{ background: T.bg, border: `1px solid ${T.border}`, color: T.text, fontSize: 16 }}
                />
              </div>

              {erroreApp && (
                <div className="text-xs p-3 rounded-lg mb-2" style={{ background: "#fee2e2", color: "#b91c1c" }}>{erroreApp}</div>
              )}
            </div>
            </div>

            {/* Footer — sempre visibile */}
            <div className="flex-shrink-0 px-5 pb-5 pt-3 border-t flex flex-col gap-2" style={{ borderColor: T.border, paddingBottom: "max(20px, env(safe-area-inset-bottom))" }}>
              <button
                onClick={salvaAppManuale}
                disabled={salvandoApp}
                className="font-bold tracking-widest"
                style={{ ...SALVA_PILLOLA, margin: "0 auto", minWidth: 220, background: T.accent, color: "#fff", letterSpacing: "0.08em", opacity: salvandoApp ? 0.7 : 1 }}
              >
                {salvandoApp ? "SALVO..." : "SALVA APPUNTAMENTO"}
              </button>
              <button onClick={() => setModalAppManuale(false)} className="w-full py-2 text-sm" style={{ color: T.textSoft, background: "transparent" }}>Annulla</button>
            </div>
          </div>
        </div>
      )}

      {modalNuovoCliente && (
        <div
          onClick={() => { setModalNuovoCliente(false); setNuovoCliente({ nome: "", tel: "", note: "" }); }}
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 10000, padding: 20 }}
        >
          <div onClick={(e) => e.stopPropagation()} style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 16, boxShadow: "0 8px 28px rgba(60,50,140,.2)", padding: "32px 28px", maxWidth: 480, width: "100%", fontFamily: "'DM Sans', 'Helvetica Neue', sans-serif", color: T.text }}>
            <h3 style={{ fontSize: 22, fontWeight: 400, margin: "0 0 6px" }}>Nuovo cliente</h3>
            <p style={{ fontSize: 13, color: T.textSoft, margin: "0 0 20px" }}>Inserisci i dati del nuovo cliente nell'anagrafica.</p>

            <label style={{ fontSize: 11, color: T.textMuted, letterSpacing: "0.15em" }}>NOME E COGNOME</label>
            <input type="text" autoFocus value={nuovoCliente.nome} onChange={(e) => setNuovoCliente({ ...nuovoCliente, nome: e.target.value })} placeholder="Es: Mario Rossi" style={{ width: "100%", padding: 12, marginTop: 6, marginBottom: 16, background: T.bg, border: `1px solid ${T.border}`, color: T.text, fontFamily: "inherit", fontSize: 14, outline: "none", borderRadius: 8 }} />

            <label style={{ fontSize: 11, color: T.textMuted, letterSpacing: "0.15em" }}>TELEFONO</label>
            <input type="tel" value={nuovoCliente.tel} onChange={(e) => setNuovoCliente({ ...nuovoCliente, tel: e.target.value })} placeholder="Es: +39 333 1234567" style={{ width: "100%", padding: 12, marginTop: 6, marginBottom: 16, background: T.bg, border: `1px solid ${T.border}`, color: T.text, fontFamily: "inherit", fontSize: 14, outline: "none", borderRadius: 8 }} />

            <label style={{ fontSize: 11, color: T.textMuted, letterSpacing: "0.15em" }}>NOTE (opzionali)</label>
            <textarea value={nuovoCliente.note} onChange={(e) => setNuovoCliente({ ...nuovoCliente, note: e.target.value })} placeholder="Es: preferenze, allergie, ecc." rows={2} style={{ width: "100%", padding: 12, marginTop: 6, marginBottom: 24, background: T.bg, border: `1px solid ${T.border}`, color: T.text, fontFamily: "inherit", fontSize: 14, outline: "none", resize: "none", borderRadius: 8 }} />

            <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
              <button onClick={() => { setModalNuovoCliente(false); setNuovoCliente({ nome: "", tel: "", note: "" }); }} style={{ padding: "11px 24px", borderRadius: 8, background: "transparent", border: `1px solid ${T.border}`, color: T.textSoft, fontFamily: "inherit", fontSize: 13, letterSpacing: "0.15em", cursor: "pointer" }}>ANNULLA</button>
              <button onClick={aggiungiCliente} disabled={!nuovoCliente.nome.trim() || !nuovoCliente.tel.trim()} style={{ padding: "11px 24px", borderRadius: 8, background: T.accent, border: "none", color: "#fff", fontFamily: "inherit", fontSize: 13, letterSpacing: "0.15em", cursor: "pointer", opacity: (!nuovoCliente.nome.trim() || !nuovoCliente.tel.trim()) ? 0.4 : 1 }}>AGGIUNGI</button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL IMPORTA CLIENTI */}
      {modalImportaClienti && (
        <div
          onClick={() => { setModalImportaClienti(false); setImportAnteprima(null); }}
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 10000, padding: 20 }}
        >
          <div onClick={(e) => e.stopPropagation()} style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 16, boxShadow: "0 8px 28px rgba(60,50,140,.2)", padding: "32px 28px", maxWidth: 480, width: "100%", fontFamily: "'DM Sans', 'Helvetica Neue', sans-serif", color: T.text }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div>
                <h3 style={{ fontSize: 22, fontWeight: 400, margin: "0 0 6px" }}>Importa clienti da CSV</h3>
                <p style={{ fontSize: 13, color: T.textSoft, margin: "0 0 20px" }}>Carica un file .csv con almeno le colonne Nome e Telefono.</p>
              </div>
              <button onClick={() => { setModalImportaClienti(false); setImportAnteprima(null); }} style={{ background: "transparent", border: "none", color: T.textMuted, fontSize: 20, cursor: "pointer", lineHeight: 1 }}>×</button>
            </div>

            {!importAnteprima ? (
              <label style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8, border: `1.5px dashed ${T.border}`, borderRadius: 12, padding: "32px 16px", cursor: "pointer", background: T.bg }}>
                <Upload className="w-6 h-6" style={{ color: T.accent }} />
                <span style={{ fontSize: 13, fontWeight: 600, color: T.accent }}>Scegli file CSV</span>
                <span style={{ fontSize: 11, color: T.textMuted }}>Colonne accettate: nome, telefono, email, note</span>
                <input type="file" accept=".csv,text/csv" style={{ display: "none" }} onChange={(e) => e.target.files[0] && gestisciFileImport(e.target.files[0])} />
              </label>
            ) : (
              <>
                <div style={{ border: `1px solid ${T.border}`, borderRadius: 8, overflow: "hidden", marginBottom: 14, maxHeight: 220, overflowY: "auto" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 12px", background: T.bg, fontSize: 10, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: T.textMuted }}>
                    <span>Nome</span><span>Telefono</span>
                  </div>
                  {importAnteprima.nuovi.slice(0, 8).map((c, i) => (
                    <div key={i} style={{ display: "flex", justifyContent: "space-between", padding: "8px 12px", fontSize: 12, borderTop: `1px solid ${T.border}`, color: T.text }}>
                      <span>{c.nome}</span><span style={{ color: T.textMuted }}>{c.tel}</span>
                    </div>
                  ))}
                  {importAnteprima.nuovi.length > 8 && (
                    <div style={{ padding: "8px 12px", fontSize: 11, color: T.textMuted, borderTop: `1px solid ${T.border}` }}>+ altri {importAnteprima.nuovi.length - 8}...</div>
                  )}
                </div>
                <div style={{ fontSize: 12, color: T.textSoft, marginBottom: 20 }}>
                  📋 <strong style={{ color: "#00b894" }}>{importAnteprima.nuovi.length} clienti</strong> pronti da importare
                  {importAnteprima.duplicati > 0 && <> · {importAnteprima.duplicati} già presenti verranno saltati</>}
                </div>
                <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
                  <button onClick={() => setImportAnteprima(null)} style={{ padding: "11px 24px", borderRadius: 8, background: "transparent", border: `1px solid ${T.border}`, color: T.textSoft, fontFamily: "inherit", fontSize: 13, letterSpacing: "0.15em", cursor: "pointer" }}>ANNULLA</button>
                  <button onClick={confermaImportClienti} disabled={importInCorso || importAnteprima.nuovi.length === 0} style={{ padding: "11px 24px", borderRadius: 8, background: T.accent, border: "none", color: "#fff", fontFamily: "inherit", fontSize: 13, letterSpacing: "0.15em", cursor: "pointer", opacity: importInCorso || importAnteprima.nuovi.length === 0 ? 0.5 : 1 }}>
                    {importInCorso ? "IMPORTO..." : `IMPORTA ${importAnteprima.nuovi.length} CLIENTI`}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* MODAL CONFERMA ELIMINA CLIENTE */}
      {confermaEliminaCliente && (
        <div onClick={() => setConfermaEliminaCliente(null)} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 10000, padding: 20 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 16, boxShadow: "0 8px 28px rgba(60,50,140,.2)", padding: "32px 28px", maxWidth: 440, width: "100%", fontFamily: "'DM Sans', 'Helvetica Neue', sans-serif", color: T.text }}>
            <h3 style={{ fontSize: 20, fontWeight: 400, margin: "0 0 12px" }}>Eliminare questo cliente?</h3>
            <p style={{ fontSize: 14, color: T.textSoft, lineHeight: 1.6, margin: "0 0 24px" }}>Verrà rimosso dall'anagrafica. Le prenotazioni passate restano in agenda per i tuoi report.</p>
            <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
              <button onClick={() => setConfermaEliminaCliente(null)} style={{ padding: "11px 24px", borderRadius: 8, background: "transparent", border: `1px solid ${T.border}`, color: T.textSoft, fontFamily: "inherit", fontSize: 13, letterSpacing: "0.15em", cursor: "pointer" }}>ANNULLA</button>
              <button onClick={eseguiEliminaCliente} style={{ padding: "11px 24px", borderRadius: 8, background: "#e5484d", border: "none", color: "#fff", fontFamily: "inherit", fontSize: 13, letterSpacing: "0.15em", cursor: "pointer" }}>ELIMINA</button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL conferma eliminazione staff */}
      {confermaEliminaStaff && (
        <div
          onClick={() => setConfermaEliminaStaff(null)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.5)",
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
              borderRadius: 16,
              boxShadow: "0 8px 28px rgba(60,50,140,.2)",
              padding: "32px 28px",
              maxWidth: 440,
              width: "100%",
              fontFamily: "'DM Sans', 'Helvetica Neue', sans-serif",
              color: T.text,
            }}
          >
            <h3 style={{ fontSize: 20, fontWeight: 400, margin: "0 0 12px" }}>
              Eliminare questo operatore?
            </h3>
            <p style={{ fontSize: 14, color: T.textSoft, lineHeight: 1.6, margin: "0 0 24px" }}>
              Le prenotazioni esistenti resteranno in agenda ma senza operatore assegnato.<br />
              Potrai sempre aggiungere nuovi operatori dopo (max {MAX_STAFF}).
            </p>
            <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
              <button
                onClick={() => setConfermaEliminaStaff(null)}
                style={{
                  padding: "11px 24px",
                  borderRadius: 8,
                  background: "transparent",
                  border: `1px solid ${T.border}`,
                  color: T.textSoft,
                  fontFamily: "inherit",
                  fontSize: 13,
                  letterSpacing: "0.15em",
                  cursor: "pointer",
                }}
              >
                ANNULLA
              </button>
              <button
                onClick={eseguiEliminaStaff}
                style={{
                  padding: "11px 24px",
                  borderRadius: 8,
                  background: "#e5484d",
                  border: "none",
                  color: "#fff",
                  fontFamily: "inherit",
                  fontSize: 13,
                  letterSpacing: "0.15em",
                  cursor: "pointer",
                }}
              >
                ELIMINA
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL conferma cambio tipo attività (in-app, funziona ovunque) */}
      {confermaCambioTipo && (
        <div
          onClick={() => setConfermaCambioTipo(null)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.5)",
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
              borderRadius: 16,
              boxShadow: "0 8px 28px rgba(60,50,140,.2)",
              padding: "32px 28px",
              maxWidth: 440,
              width: "100%",
              fontFamily: "'DM Sans', 'Helvetica Neue', sans-serif",
              color: T.text,
            }}
          >
            <h3 style={{ fontSize: 20, fontWeight: 400, margin: "0 0 12px" }}>
              Cambiare attività in "{CONFIG_ATTIVITA[confermaCambioTipo].nome}"?
            </h3>
            <p style={{ fontSize: 14, color: T.textSoft, lineHeight: 1.6, margin: "0 0 24px" }}>
              I servizi attuali verranno eliminati. Potrai aggiungere i tuoi servizi per <strong style={{ color: T.text }}>{CONFIG_ATTIVITA[confermaCambioTipo].nome}</strong> dalla sezione Servizi.
            </p>
            <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
              <button
                onClick={() => setConfermaCambioTipo(null)}
                style={{
                  padding: "11px 24px",
                  borderRadius: 8,
                  background: "transparent",
                  border: `1px solid ${T.border}`,
                  color: T.textSoft,
                  fontFamily: "inherit",
                  fontSize: 13,
                  letterSpacing: "0.15em",
                  cursor: "pointer",
                }}
              >
                ANNULLA
              </button>
              <button
                onClick={eseguiCambioTipo}
                style={{
                  padding: "11px 24px",
                  borderRadius: 8,
                  background: T.accent,
                  border: "none",
                  color: "#fff",
                  fontFamily: "inherit",
                  fontSize: 13,
                  letterSpacing: "0.15em",
                  cursor: "pointer",
                }}
              >
                CONFERMA
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
