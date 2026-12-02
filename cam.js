/* Telecamera Beppiani Home: video in diretta dall'iPad al telefono (WebRTC), senza account.
   - Il video va direttamente tra i due dispositivi; per trovare la strada si usano i server STUN gratuiti di Google.
   - Per mettersi in contatto (offerta / risposta) i due si scambiano pochi messaggi tramite ntfy.sh
     (servizio gratuito senza account). I messaggi sono cifrati (AES-GCM) con il "segreto" del link,
     la parte dopo il # che non viene mai mandata a nessun server: ntfy.sh vede solo testo illeggibile.
   - Il nome del canale su ntfy.sh è ricavato dal segreto ma non permette di risalirci.
   Solo JavaScript compatibile con iOS 12 (niente => , ?. , ecc.). */
var Cam = (function () {
  var NTFY = "https://ntfy.sh/";
  var ICE = [{ urls: "stun:stun.l.google.com:19302" }, { urls: "stun:stun1.l.google.com:19302" }];
  var PEZZO = 3000;   /* ntfy.sh accetta messaggi fino a 4096 byte: quelli lunghi vanno a pezzi */

  function b64(buf) { var b = new Uint8Array(buf), s = ""; for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s); }
  function deb64(t) { var s = atob(t), b = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; }
  function b64url(buf) { return b64(buf).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
  function casuale(n) { var b = new Uint8Array(n); crypto.getRandomValues(b); return b64url(b); }
  function hex(buf) { var b = new Uint8Array(buf), s = ""; for (var i = 0; i < b.length; i++) s += (b[i] < 16 ? "0" : "") + b[i].toString(16); return s; }

  /* dal segreto: nome del canale ntfy e chiave AES */
  function prepara(segreto) {
    var enc = new TextEncoder(), canale;
    return crypto.subtle.digest("SHA-256", enc.encode("beppiani-canale:" + segreto)).then(function (h) {
      canale = "bh-" + hex(h).slice(0, 32);
      return crypto.subtle.digest("SHA-256", enc.encode("beppiani-chiave:" + segreto));
    }).then(function (k) {
      return crypto.subtle.importKey("raw", k, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
    }).then(function (chiave) {
      return { canale: canale, chiave: chiave };
    });
  }

  /* Canale cifrato su ntfy.sh. alMessaggio(oggetto) riceve oggetto._da = chi l'ha mandato.
     I propri messaggi vengono ignorati. */
  function Canale(segreto, alMessaggio, alloStato) {
    var self = this;
    this.mio = casuale(6);
    this.pezzi = {};
    this.alMessaggio = alMessaggio;
    this.alloStato = alloStato || function () {};
    this.pronto = prepara(segreto).then(function (p) {
      self.p = p;
      return new Promise(function (ok) {
        var es = new EventSource(NTFY + p.canale + "/sse");
        es.onopen = function () { self.alloStato("aperto"); ok(); };
        es.onerror = function () { self.alloStato("riprovo"); };
        es.onmessage = function (e) {
          var m; try { m = JSON.parse(e.data); } catch (x) { return; }
          if (m.event === "message" && m.message) self.ricevi(m.message);
        };
        self.es = es;
        setTimeout(ok, 8000);   /* se onopen non arriva, si prova lo stesso */
      });
    });
  }
  Canale.prototype.manda = function (obj) {
    var self = this, iv = new Uint8Array(12);
    crypto.getRandomValues(iv);
    return this.pronto.then(function () {
      return crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, self.p.chiave, new TextEncoder().encode(JSON.stringify(obj)));
    }).then(function (ct) {
      var testo = b64(iv) + "." + b64(ct), id = casuale(4), n = Math.ceil(testo.length / PEZZO), catena = Promise.resolve();
      function pezzo(i) {
        return function () {
          return fetch(NTFY + self.p.canale + "?cache=no&firebase=no", {
            method: "POST", body: self.mio + "|" + id + "|" + i + "|" + n + "|" + testo.substr(i * PEZZO, PEZZO)
          }).then(function (r) { if (!r.ok) throw new Error("ntfy.sh ha risposto " + r.status); });
        };
      }
      for (var i = 0; i < n; i++) catena = catena.then(pezzo(i));
      return catena;
    });
  };
  Canale.prototype.ricevi = function (txt) {
    var self = this, parti = txt.split("|");
    if (parti.length !== 5 || parti[0] === this.mio || !this.p) return;
    var chi = parti[0], k = chi + parti[1], i = +parti[2], n = +parti[3];
    var r = this.pezzi[k] || (this.pezzi[k] = { parti: [], arrivati: 0 });
    if (r.parti[i] === undefined) { r.parti[i] = parti[4]; r.arrivati++; }
    if (r.arrivati < n) return;
    delete this.pezzi[k];
    var pz = r.parti.join("").split(".");
    if (pz.length !== 2) return;
    crypto.subtle.decrypt({ name: "AES-GCM", iv: deb64(pz[0]) }, this.p.chiave, deb64(pz[1])).then(function (chiaro) {
      var obj = JSON.parse(new TextDecoder().decode(chiaro));
      obj._da = chi;
      self.alMessaggio(obj);
    }, function () { /* chiave diversa o messaggio rovinato: lo ignoro */ });
  };
  Canale.prototype.chiudi = function () { if (this.es) this.es.close(); };

  /* aspetta che il collegamento abbia raccolto le sue "strade" (candidati ICE), al massimo 4 s */
  function aspettaCandidati(pc) {
    return new Promise(function (ok) {
      var fatto = false;
      function fine() { if (!fatto) { fatto = true; ok(); } }
      if (pc.iceGatheringState === "complete") return fine();
      pc.addEventListener("icegatheringstatechange", function () { if (pc.iceGatheringState === "complete") fine(); });
      pc.addEventListener("icecandidate", function (e) { if (!e.candidate) fine(); });
      setTimeout(fine, 4000);
    });
  }

  /* che tipo di strada ha usato il collegamento: host = stessa rete, srflx = attraverso internet, relay = ponte */
  function tipoStrada(pc) {
    if (!pc.getStats) return Promise.resolve("");
    return pc.getStats().then(function (st) {
      var coppia = null, locali = {}, remoti = {};
      st.forEach(function (s) {
        if (s.type === "candidate-pair" && (s.selected || s.nominated) && s.state === "succeeded") coppia = coppia || s;
        if (s.type === "local-candidate") locali[s.id] = s;
        if (s.type === "remote-candidate") remoti[s.id] = s;
      });
      if (!coppia) return "";
      var l = locali[coppia.localCandidateId], r = remoti[coppia.remoteCandidateId];
      return (l ? l.candidateType : "?") + " → " + (r ? r.candidateType : "?");
    })["catch"](function () { return ""; });
  }

  function nuovoSegreto() { return casuale(16); }

  return { Canale: Canale, ICE: ICE, aspettaCandidati: aspettaCandidati, tipoStrada: tipoStrada, nuovoSegreto: nuovoSegreto, casuale: casuale };
})();
