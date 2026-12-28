/* =====================================================================
   TuL’asOuPas — configuration (à modifier sur GitHub : crayon ✏️ puis Commit)
   ===================================================================== */
window.QB_CONFIG = {
  // ---- Réglages avancés : rien à toucher, tout fonctionne sans compte ----

  // Relais de secours pour la 4G/5G et les Wi-Fi qui isolent les appareils :
  // serveurs publics gratuits, messages chiffrés. Activé d'office ; false pour le désactiver.
  RELAIS_PUBLIC: true,

  // Conseillé pour les soirées : votre propre relais, gratuit, sur le port 443 (celui des sites web),
  // donc accepté aussi par les Wi-Fi très filtrés. Supabase → Project Settings → API :
  //   url = Project URL, key = clé « publishable » (ou « anon public »). JAMAIS la clé secrète / service_role.
  RELAIS_SUPABASE: { url: "https://ifjiysdhxmidiswcsiuq.supabase.co", key: "sb_publishable_SIPHCGlAX9nt2SN1-Wkr4g_46K7mptJ" },

  // Optionnel : URL d'un relais TURN privé (ex. compte Metered).
  TURN_API_URL: "",

  // Optionnel : serveur de mise en relation perso. Exemple :
  // { host: "mon-serveur.onrender.com", port: 443, path: "/", secure: true }
  PEER_SERVER: null
};
