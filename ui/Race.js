.pragma library
// Cordolo Race's rules, with nothing drawn: the circuits, the cups and their
// points, who holds which record, and what is kept of each player.

// A circuit is two waves a side: x and y are [height, turns, height, turns] over
// the world's 14400 units; all turns even, and it closes after half of them (lap).
// map: its corners seen from above. tunnel: where in each 300 rows of road one begins (300: none), up to row 272;
// gate: rows between gates; ground and city: how high; hue: its colour.
var circuits = [
    {id: "lungomare",    name: "Lungomare",    x: [75, 14, 10, 38], y: [6, 20, 2, 44], map: [0, 10, 16, 10, 16, 3, 11, 3, 11, 6, 5, 6, 5, 0, 0, 0],   lap: 7200,  laps: 4, tunnel: 300, gate: 36, ground: 0.5,  city: 0.35, hue: 0.52, music: "afterburn"},
    {id: "tangenziale",  name: "Tangenziale",  x: [40, 29, 7, 63],  y: [8, 31, 3, 70], map: [0, 10, 6, 10, 6, 8, 10, 8, 10, 10, 16, 10, 16, 0, 10, 0, 10, 2, 6, 2, 6, 0, 0, 0],   lap: 14400, laps: 2, tunnel: 150, gate: 18, ground: 0.4,  city: 1.5,  hue: 0.14, music: "volt"},
    {id: "vesuvio",      name: "Vesuvio",      x: [34, 30, 8, 58],  y: [28, 22, 6, 50], map: [0, 10, 16, 10, 16, 7, 13, 7, 13, 4, 10, 4, 10, 0, 6, 0, 6, 4, 3, 4, 3, 7, 0, 7],  lap: 7200,  laps: 4, tunnel: 230, gate: 18, ground: 2.2,  city: 0,    hue: 0.03, music: "piston"},
    {id: "molo",         name: "Molo 7",       x: [50, 19, 12, 47], y: [4, 26, 2, 57], map: [0, 10, 16, 10, 16, 0, 13, 0, 13, 6, 10, 6, 10, 0, 7, 0, 7, 6, 4, 6, 4, 2, 0, 2],   lap: 14400, laps: 2, tunnel: 300, gate: 30, ground: 0.15, city: 0.5,  hue: 0.38, music: "hyperion"},
    {id: "spaccanapoli", name: "Spaccanapoli", x: [18, 46, 9, 74],  y: [8, 40, 3, 82], map: [0, 10, 5, 10, 5, 7, 12, 7, 12, 10, 16, 10, 16, 0, 11, 0, 11, 3, 4, 3, 4, 0, 0, 0],   lap: 7200,  laps: 4, tunnel: 240, gate: 12, ground: 0.6,  city: 1.1,  hue: 0.85, music: "volt"},
    {id: "purgatorio",   name: "Purgatorio",   x: [28, 33, 9, 67],  y: [22, 27, 6, 61], map: [0, 10, 16, 10, 16, 4, 12, 4, 12, 7, 9, 7, 9, 0, 5, 0, 5, 5, 3, 5, 3, 2, 0, 2],  lap: 14400, laps: 2, tunnel: 180, gate: 18, ground: 1.6,  city: 1.2,  hue: 0.75, music: "piston"}
];
// A circuit driven the other way round: what went left goes right.
function circuit(id) {
    var back = /-r$/.test(id), key = id.replace(/-r$/, "");
    for (var i=0; i<circuits.length; i++) if (circuits[i].id === key) {
        if (!back) return circuits[i];
        var c = {}; for (var k in circuits[i]) c[k] = circuits[i][k];
        c.id = id; c.name = c.name + " R"; c.x = [-c.x[0], c.x[1], -c.x[2], c.x[3]]; c.hue = (c.hue + 0.5) % 1;
        return c;
    }
    return circuits[0];
}
var cups = [
    {id: "ferro", level: 0, races: ["lungomare", "tangenziale", "vesuvio", "molo"]},
    {id: "acciaio", level: 1, races: ["spaccanapoli", "molo-r", "purgatorio", "tangenziale"]},
    {id: "titanio", level: 2, races: ["vesuvio-r", "lungomare-r", "spaccanapoli-r", "purgatorio-r"]}
];
var points = [10, 7, 5, 3, 1];
// The rivals' pace, in units a second, and how often they use a weapon.
var levels = [{pace: 222, spread: 7, arms: 24}, {pace: 238, spread: 6, arms: 17}, {pace: 251, spread: 5, arms: 12}];
var weapons = ["missile", "mine", "wave", "shield", "boost"];

function clean(name) { return String(name || "").toUpperCase().replace(/[^A-Z0-9 ]/g, "").replace(/^ +/, "").slice(0, 10); }
function whole(v, low, high, other) { return typeof v === "number" && v >= low && v <= high && v === Math.floor(v) ? v : other; }
function good(v) { return typeof v === "number" && isFinite(v) && v > 0; }

// What is kept, checked: nothing in it can be trusted to be there or whole.
//   players [{name, ship, cup (unlocked), season: null | {cup, race, points, ship}}]
//   records {circuit: {lap: [{name, time}], race: [...]}}, five of each, best first
function valid(d) {
    d = d && typeof d === "object" ? d : {};
    var out = {players: [], at: 0, level: whole(d.level, 0, 2, 0), records: {}}, seen = {}, i, k;
    var list = Array.isArray(d.players) ? d.players : [];
    for (i=0; i<list.length && out.players.length<8; i++) {
        var p = list[i] || {}, name = clean(p.name);
        if (name === "" || seen[name]) continue;
        seen[name] = true;
        out.players.push({name: name, ship: whole(p.ship, 0, 4, 0), cup: whole(p.cup, 0, cups.length, 0), season: season(p.season)});
    }
    out.at = whole(d.at, 0, Math.max(0, out.players.length - 1), 0);
    for (i=0; i<circuits.length; i++) for (k=0; k<2; k++) {
        var id = circuits[i].id + (k ? "-r" : ""), r = d.records && d.records[id];
        if (r) out.records[id] = {lap: times(r.lap), race: times(r.race)};
    }
    return out;
}
function times(list) {
    return (Array.isArray(list) ? list : []).filter(function(t) { return t && good(t.time) && clean(t.name) !== ""; })
        .map(function(t) { return {name: clean(t.name), time: t.time}; }).sort(function(a, b) { return a.time - b.time; }).slice(0, 5);
}
function season(s) {
    if (!s || typeof s !== "object") return null;
    var cup = whole(s.cup, 0, cups.length - 1, -1);
    if (cup < 0 || !Array.isArray(s.points) || s.points.length !== 5) return null;
    return {cup: cup, race: whole(s.race, 0, cups[cup].races.length, 0), ship: whole(s.ship, 0, 4, 0), points: s.points.map(function(p) { return whole(p, 0, 999, 0); })};
}
function copy(d) { return JSON.parse(JSON.stringify(d)); }
function addPlayer(d, name) {
    d = copy(d); name = clean(name).replace(/ +$/, "");
    if (name === "") return d;
    for (var i=0; i<d.players.length; i++) if (d.players[i].name === name) { d.at = i; return d; }
    if (d.players.length >= 8) return d;
    d.players.push({name: name, ship: 0, cup: 0, season: null}); d.at = d.players.length - 1;
    return d;
}
// The records stay: they were driven.
function dropPlayer(d, at) { d = copy(d); d.players.splice(at, 1); d.at = Math.max(0, Math.min(d.at > at ? d.at - 1 : d.at, d.players.length - 1)); return d; }
// One player holds one line of a table, the best. Returns the rank, 0 for none.
function record(d, id, kind, name, time) {
    if (!good(time) || clean(name) === "") return 0;
    if (!d.records[id]) d.records[id] = {lap: [], race: []};
    var list = d.records[id][kind].slice(0), i, old = -1;
    for (i=0; i<list.length; i++) if (list[i].name === clean(name)) old = i;
    if (old >= 0) { if (list[old].time <= time) return 0; list.splice(old, 1); }
    list.push({name: clean(name), time: Math.round(time*100)/100});
    list = times(list); d.records[id][kind] = list;
    for (i=0; i<list.length; i++) if (list[i].name === clean(name)) return i + 1;
    return 0;
}
function bestLap(d, id) { var r = d.records[id]; return r && r.lap.length ? r.lap[0].time : 0; }
function newSeason(cup, ship) { return {cup: cup, race: 0, ship: ship, points: [0, 0, 0, 0, 0]}; }
// order: the ships by arrival, 0 the player. The season with the race counted in.
function score(s, order) {
    s = copy(s);
    for (var i=0; i<order.length; i++) s.points[order[i]] += points[i] || 0;
    s.race++;
    return s;
}
// The ships by points; a tie goes to the player, then to the lower number.
function standing(s) { return [0, 1, 2, 3, 4].sort(function(a, b) { return s.points[b] - s.points[a] || a - b; }); }
function over(s) { return s.race >= cups[s.cup].races.length; }
// A weapon by place: what catches up for those behind, what defends for the first.
function draw(place, chance) {
    var odds = place === 1 ? [0, 4, 1, 4, 1] : place === 2 ? [3, 3, 2, 2, 2] : [4, 1, 2, 1, 4], sum = 0, i;
    for (i=0; i<5; i++) sum += odds[i];
    chance *= sum;
    for (i=0; i<5; i++) { chance -= odds[i]; if (chance < 0) return i + 1; }
    return 5;
}
// The circuit seen from above, a sketch in the menus' own style: straight lines,
// and every corner cut at 45 degrees. (The road itself only says how it bends.)
// The points in the order they are driven, from the middle of the first side, in
// a box of 1.6 by 1.
function outline(c) {
    var p = [], out = [], i, n = c.map.length/2;
    for (i=0; i<n; i++) p.push([c.map[2*i]/10, c.map[2*i + 1]/10]);
    out.push([(p[0][0] + p[1][0])/2, (p[0][1] + p[1][1])/2]);
    for (i=1; i<=n; i++) {
        var a = p[i - 1], b = p[i % n], d = p[(i + 1) % n], before = Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]), after = Math.abs(d[0] - b[0]) + Math.abs(d[1] - b[1]);
        var cut = Math.min(0.13, 0.42*Math.min(before, after));
        out.push([b[0] + (a[0] - b[0])/before*cut, b[1] + (a[1] - b[1])/before*cut], [b[0] + (d[0] - b[0])/after*cut, b[1] + (d[1] - b[1])/after*cut]);
    }
    return /-r$/.test(c.id) ? [out[0]].concat(out.slice(1).reverse()) : out;
}
function clockText(s) { if (!good(s)) return "-:--.--"; var m = Math.floor(s/60), r = s - m*60; return m + ":" + (r < 10 ? "0" : "") + r.toFixed(2); }

// The game's words, in the order of tongues.
var tongues = ["en", "it", "es", "de", "pl", "fr", "pt", "pt_br", "nl", "cs"];
var words = {
    cup: "Championship|Campionato|Campeonato|Meisterschaft|Mistrzostwa|Championnat|Campeonato|Campeonato|Kampioenschap|Šampionát",
    single: "Single race|Gara singola|Carrera única|Einzelrennen|Pojedynczy wyścig|Course simple|Corrida única|Corrida única|Losse race|Jeden závod",
    trial: "Time trial|Giro a tempo|Contrarreloj|Zeitfahren|Jazda na czas|Contre-la-montre|Contrarrelógio|Contrarrelógio|Tijdrit|Časovka",
    records: "Records|Record|Récords|Rekorde|Rekordy|Records|Recordes|Recordes|Records|Rekordy",
    player: "Player|Giocatore|Jugador|Spieler|Gracz|Joueur|Jogador|Jogador|Speler|Hráč",
    music: "Music|Musica|Música|Musik|Muzyka|Musique|Música|Música|Muziek|Hudba",
    "new": "New player|Nuovo giocatore|Nuevo jugador|Neuer Spieler|Nowy gracz|Nouveau joueur|Novo jogador|Novo jogador|Nieuwe speler|Nový hráč",
    drop: "Remove a player|Elimina un giocatore|Eliminar un jugador|Spieler löschen|Usuń gracza|Supprimer un joueur|Remover um jogador|Remover um jogador|Speler verwijderen|Odebrat hráče",
    name: "What is your name?|Come ti chiami?|¿Cómo te llamas?|Wie heißt du?|Jak masz na imię?|Comment t’appelles-tu ?|Como te chamas?|Qual é o seu nome?|Hoe heet je?|Jak se jmenuješ?",
    done: "Done|Fatto|Listo|Fertig|Gotowe|Terminé|Pronto|Pronto|Klaar|Hotovo",
    level: "Difficulty|Difficoltà|Dificultad|Schwierigkeit|Trudność|Difficulté|Dificuldade|Dificuldade|Niveau|Obtížnost",
    level0: "Easy|Facile|Fácil|Leicht|Łatwy|Facile|Fácil|Fácil|Makkelijk|Lehká",
    level1: "Medium|Media|Media|Mittel|Średni|Moyen|Média|Média|Gemiddeld|Střední",
    level2: "Hard|Difficile|Difícil|Schwer|Trudny|Difficile|Difícil|Difícil|Moeilijk|Těžká",
    locked: "Finish the cup before in the top three|Arriva nei primi tre nella coppa precedente|Termina entre los tres primeros en la copa anterior|Im vorigen Pokal unter die ersten drei kommen|Zajmij miejsce w pierwszej trójce poprzedniego pucharu|Finir dans les trois premiers de la coupe précédente|Termina nos três primeiros da taça anterior|Termine entre os três primeiros da copa anterior|Eindig bij de eerste drie in de vorige beker|Dojeď do třetího místa v předchozím poháru",
    laps: "Laps|Giri|Vueltas|Runden|Okrążenia|Tours|Voltas|Voltas|Ronden|Kola",
    race: "Race|Gara|Carrera|Rennen|Wyścig|Course|Corrida|Corrida|Race|Závod",
    lap: "Lap|Giro|Vuelta|Runde|Okrążenie|Tour|Volta|Volta|Ronde|Kolo",
    resume: "Resume|Riprendi|Continuar|Weiter|Wznów|Reprendre|Continuar|Continuar|Doorgaan|Pokračovat",
    restart: "Restart|Ricomincia|Reiniciar|Neu starten|Od nowa|Recommencer|Recomeçar|Recomeçar|Opnieuw|Znovu",
    quit: "Leave the race|Lascia la gara|Abandonar la carrera|Rennen verlassen|Opuść wyścig|Quitter la course|Abandonar a corrida|Sair da corrida|Race verlaten|Opustit závod",
    next: "Next race|Prossima gara|Siguiente carrera|Nächstes Rennen|Następny wyścig|Course suivante|Próxima corrida|Próxima corrida|Volgende race|Další závod",
    again: "Again|Ancora|Otra vez|Noch einmal|Jeszcze raz|Encore|Outra vez|De novo|Nog een keer|Ještě jednou",
    menu: "Menu|Menu|Menú|Menü|Menu|Menu|Menu|Menu|Menu|Menu",
    pause: "Pause|Pausa|Pausa|Pause|Pauza|Pause|Pausa|Pausa|Pauze|Pauza",
    standing: "Standings|Classifica|Clasificación|Tabelle|Klasyfikacja|Classement|Classificação|Classificação|Stand|Pořadí",
    won: "The cup is yours!|La coppa è tua!|¡La copa es tuya!|Der Pokal gehört dir!|Puchar jest twój!|La coupe est à toi !|A taça é tua!|A copa é sua!|De beker is van jou!|Pohár je tvůj!",
    ended: "Cup over|Coppa finita|Copa terminada|Pokal beendet|Koniec pucharu|Coupe terminée|Taça terminada|Copa encerrada|Beker afgelopen|Konec poháru",
    record: "New record|Nuovo record|Nuevo récord|Neuer Rekord|Nowy rekord|Nouveau record|Novo recorde|Novo recorde|Nieuw record|Nový rekord",
    bestlap: "Fastest lap|Giro migliore|Vuelta rápida|Schnellste Runde|Najlepsze okrążenie|Meilleur tour|Melhor volta|Melhor volta|Snelste ronde|Nejrychlejší kolo",
    bestrace: "Fastest race|Gara migliore|Mejor carrera|Schnellstes Rennen|Najlepszy wyścig|Meilleure course|Melhor corrida|Melhor corrida|Snelste race|Nejrychlejší závod",
    nobody: "Nobody yet|Ancora nessuno|Nadie todavía|Noch niemand|Jeszcze nikt|Personne encore|Ainda ninguém|Ninguém ainda|Nog niemand|Zatím nikdo",
    reverse: "◀ ▶ other way round|◀ ▶ senso inverso|◀ ▶ sentido inverso|◀ ▶ Gegenrichtung|◀ ▶ odwrotny kierunek|◀ ▶ sens inverse|◀ ▶ sentido inverso|◀ ▶ sentido inverso|◀ ▶ andersom|◀ ▶ opačný směr",
    shake: "Shake the remote to steer by tilting it|Scuoti il telecomando per guidare inclinandolo|Agita el mando para conducir inclinándolo|Fernbedienung schütteln, um durch Neigen zu lenken|Potrząśnij pilotem, aby sterować przechylaniem|Secouer la télécommande pour diriger en l’inclinant|Abana o comando para conduzir inclinando-o|Balance o controle para guiar inclinando-o|Schud de afstandsbediening om door kantelen te sturen|Zatřes ovladačem a říď nakláněním",
    go: "GO!|VIA!|¡YA!|LOS!|START!|PARTEZ !|JÁ!|JÁ!|START!|START!",
    incoming: "Missile incoming|Missile in arrivo|Misil en camino|Rakete im Anflug|Nadlatuje rakieta|Missile en approche|Míssil a caminho|Míssil a caminho|Raket op komst|Blíží se raketa",
    fire: "Weapon|Arma|Arma|Waffe|Broń|Arme|Arma|Arma|Wapen|Zbraň",
    press: "Press OK|Premi OK|Pulsa OK|OK drücken|Naciśnij OK|Appuyer sur OK|Premir OK|Aperte OK|Druk op OK|Stisknout OK",
    missile: "Missile|Missile|Misil|Rakete|Rakieta|Missile|Míssil|Míssil|Raket|Raketa",
    mine: "Mine|Mina|Mina|Mine|Mina|Mine|Mina|Mina|Mijn|Mina",
    wave: "Shock wave|Onda d’urto|Onda de choque|Druckwelle|Fala uderzeniowa|Onde de choc|Onda de choque|Onda de choque|Schokgolf|Rázová vlna",
    shield: "Shield|Scudo|Escudo|Schild|Tarcza|Bouclier|Escudo|Escudo|Schild|Štít",
    boost: "Extra turbo|Turbo extra|Turbo extra|Extra-Turbo|Dodatkowe turbo|Turbo en plus|Turbo extra|Turbo extra|Extra turbo|Turbo navíc",
    ferro: "Iron Cup|Coppa Ferro|Copa Hierro|Eisenpokal|Puchar Żelaza|Coupe de fer|Taça de Ferro|Copa de Ferro|IJzeren beker|Železný pohár",
    acciaio: "Steel Cup|Coppa Acciaio|Copa Acero|Stahlpokal|Puchar Stali|Coupe d’acier|Taça de Aço|Copa de Aço|Stalen beker|Ocelový pohár",
    titanio: "Titanium Cup|Coppa Titanio|Copa Titanio|Titanpokal|Puchar Tytanu|Coupe de titane|Taça de Titânio|Copa de Titânio|Titanium beker|Titanový pohár"
};
function word(key, lang) { var all = (words[key] || key).split("|"); return all[Math.max(0, tongues.indexOf(lang))] || all[0]; }
