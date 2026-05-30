
import React, { useEffect, useMemo, useState } from "react";
import "./styles.css";

const STORAGE_KEY = "troupeau_ovin_v3";

const defaultData = {
  animaux: [],
  saillies: [],
  soins: [],
  agnelages: [],
  lots: [],
  alertesManuelles: [],
};

function uid() {
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function addDays(dateString, days) {
  if (!dateString) return "";
  const d = new Date(`${dateString}T00:00:00`);
  if (Number.isNaN(d.getTime())) return "";
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function formatDate(dateString) {
  if (!dateString) return "—";
  const d = new Date(`${dateString}T00:00:00`);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("fr-FR");
}

function daysUntil(dateString) {
  if (!dateString) return null;
  const today = new Date(`${todayISO()}T00:00:00`);
  const d = new Date(`${dateString}T00:00:00`);
  if (Number.isNaN(d.getTime())) return null;
  return Math.round((d - today) / 86400000);
}

function normalizeData(value) {
  return {
    animaux: Array.isArray(value?.animaux) ? value.animaux : [],
    saillies: Array.isArray(value?.saillies) ? value.saillies : [],
    soins: Array.isArray(value?.soins) ? value.soins : [],
    agnelages: Array.isArray(value?.agnelages) ? value.agnelages : [],
    lots: Array.isArray(value?.lots) ? value.lots : [],
    alertesManuelles: Array.isArray(value?.alertesManuelles) ? value.alertesManuelles : [],
  };
}

function loadData() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultData;
    return normalizeData(JSON.parse(raw));
  } catch {
    return defaultData;
  }
}

function saveData(data) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalizeData(data)));
  } catch {}
}

function Button({ children, onClick, variant = "primary", type = "button" }) {
  return (
    <button type={type} onClick={onClick} className={`btn ${variant}`}>
      {children}
    </button>
  );
}

function Card({ children, className = "" }) {
  return <div className={`card ${className}`}>{children}</div>;
}

function EmptyState({ text }) {
  return <div className="empty">{text}</div>;
}

export default function App() {
  const [data, setData] = useState(() => loadData());
  const [tab, setTab] = useState("troupeau");
  const [query, setQuery] = useState("");
  const [lastSaved, setLastSaved] = useState(null);

  const cleanData = normalizeData(data);
  const animaux = cleanData.animaux;

  useEffect(() => {
    saveData(cleanData);
    setLastSaved(new Date());
  }, [data]);

  function update(partial) {
    setData((prev) => normalizeData({ ...normalizeData(prev), ...partial }));
  }

  function animalName(id) {
    const a = animaux.find((x) => x.id === id);
    if (!a) return "Animal non renseigné";
    return `${a.numero || "Sans numéro"}${a.nom ? ` - ${a.nom}` : ""}`;
  }

  function derniereSaillieAnimal(animalId) {
    const saillies = cleanData.saillies
      .filter((s) => s.animalId === animalId && s.dateSaillie)
      .sort((a, b) => b.dateSaillie.localeCompare(a.dateSaillie));
    return saillies[0] || null;
  }

  function miseBasPrevueAnimal(animalId) {
    const saillie = derniereSaillieAnimal(animalId);
    if (!saillie) return "";
    return addDays(saillie.dateSaillie, 145);
  }

  const alertesAuto = useMemo(() => {
    const list = [];

    cleanData.saillies.forEach((s) => {
      if (!s.dateSaillie) return;
      list.push({
        id: `terme-${s.id}`,
        titre: `Mise bas prévue : ${animalName(s.animalId)}`,
        date: addDays(s.dateSaillie, 145),
        type: "Reproduction",
        note: `Calculée à 145 jours après la saillie du ${formatDate(s.dateSaillie)}.`,
        auto: true,
      });
    });

    cleanData.agnelages.forEach((a) => {
      if (!a.date) return;
      list.push({
        id: `j8-${a.id}`,
        titre: `Contrôle J+8 après agnelage : ${animalName(a.animalId)}`,
        date: addDays(a.date, 8),
        type: "Agnelage",
        note: "Vérifier brebis, agneaux, mamelle, nombrils, croissance et comportement.",
        auto: true,
      });
    });

    const currentYear = new Date().getFullYear();
    animaux
      .filter((a) => a.categorie === "Agnelle")
      .forEach((a) => {
        list.push({
          id: `vermifuge-${a.id}-${currentYear}`,
          titre: `Vermifuge mi-octobre : ${a.numero || a.nom || "agnelle"}`,
          date: `${currentYear}-10-15`,
          type: "Santé",
          note: "Alerte automatique annuelle pour les agnelles.",
          auto: true,
        });
      });

    cleanData.alertesManuelles.forEach((a) => {
      list.push({ ...a, type: a.type || "Manuelle", auto: false });
    });

    return list.filter((a) => a.date).sort((a, b) => a.date.localeCompare(b.date));
  }, [data]);

  const prochainesAlertes = alertesAuto.filter((a) => {
    const d = daysUntil(a.date);
    return d !== null && d >= -7 && d <= 45;
  });

  const filteredAnimaux = animaux.filter((a) => {
    const text = `${a.numero || ""} ${a.nom || ""} ${a.categorie || ""} ${a.race || ""} ${a.localisation || ""}`.toLowerCase();
    return text.includes(query.toLowerCase());
  });

  function addAnimal() {
    update({
      animaux: [
        ...animaux,
        { id: uid(), numero: "", nom: "", categorie: "Brebis", race: "", dateNaissance: "", localisation: "", notes: "" },
      ],
    });
  }

  function updateAnimal(id, field, value) {
    update({ animaux: animaux.map((a) => (a.id === id ? { ...a, [field]: value } : a)) });
  }

  function deleteAnimal(id) {
    update({
      animaux: animaux.filter((a) => a.id !== id),
      lots: cleanData.lots.map((lot) => ({
        ...lot,
        animalIds: Array.isArray(lot.animalIds) ? lot.animalIds.filter((animalId) => animalId !== id) : [],
      })),
    });
  }

  function addLot() {
    update({
      lots: [...cleanData.lots, { id: uid(), nom: "Nouveau lot", dateCreation: todayISO(), animalIds: [], notes: "" }],
    });
  }

  function updateLot(id, field, value) {
    update({ lots: cleanData.lots.map((lot) => (lot.id === id ? { ...lot, [field]: value } : lot)) });
  }

  function addAnimalToLot(lotId, animalId) {
    if (!animalId) return;
    update({
      lots: cleanData.lots.map((lot) => {
        if (lot.id !== lotId) return lot;
        const current = Array.isArray(lot.animalIds) ? lot.animalIds : [];
        if (current.includes(animalId)) return lot;
        return { ...lot, animalIds: [...current, animalId] };
      }),
    });
  }

  function removeAnimalFromLot(lotId, animalId) {
    update({
      lots: cleanData.lots.map((lot) => {
        if (lot.id !== lotId) return lot;
        const current = Array.isArray(lot.animalIds) ? lot.animalIds : [];
        return { ...lot, animalIds: current.filter((id) => id !== animalId) };
      }),
    });
  }

  function deleteLot(id) {
    update({ lots: cleanData.lots.filter((lot) => lot.id !== id) });
  }

  function addSaillie(mode = "Monte naturelle") {
    update({
      saillies: [...cleanData.saillies, { id: uid(), mode, animalId: animaux[0]?.id || "", dateSaillie: todayISO(), belier: "", notes: "" }],
    });
  }

  function addSoin() {
    update({
      soins: [...cleanData.soins, { id: uid(), animalId: animaux[0]?.id || "", date: todayISO(), soin: "", produit: "", dose: "", rappel: "", notes: "" }],
    });
  }

  function addAgnelage() {
    update({
      agnelages: [...cleanData.agnelages, { id: uid(), animalId: animaux[0]?.id || "", date: todayISO(), nbAgneaux: "", vivants: "", notes: "" }],
    });
  }

  function addAlerte() {
    update({
      alertesManuelles: [...cleanData.alertesManuelles, { id: uid(), titre: "", date: todayISO(), type: "Manuelle", note: "" }],
    });
  }

  function updateList(listName, id, field, value) {
    const list = cleanData[listName] || [];
    update({ [listName]: list.map((x) => (x.id === id ? { ...x, [field]: value } : x)) });
  }

  function deleteFromList(listName, id) {
    const list = cleanData[listName] || [];
    update({ [listName]: list.filter((x) => x.id !== id) });
  }

  function exportData() {
    const blob = new Blob([JSON.stringify(cleanData, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sauvegarde-troupeau-ovin-${todayISO()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function importData(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const imported = JSON.parse(String(reader.result || "{}"));
        setData(normalizeData(imported));
      } catch {
        alert("Le fichier de sauvegarde n'est pas lisible.");
      }
    };
    reader.readAsText(file);
  }

  const tabs = [
    ["troupeau", "🐑 Troupeau"],
    ["sante", "💊 Santé"],
    ["planning", "📅 Planning"],
    ["reproduction", "🐣 Reproduction"],
    ["lots", "📋 Lots"],
    ["localisation", "📍 Localisation"],
  ];

  return (
    <div className="app">
      <div className="container">
        <header className="header">
          <div>
            <h1>Application troupeau ovin</h1>
            <p>Gestion simple du troupeau, santé, reproduction, lots, planning et localisation.</p>
          </div>
          <div className="actions">
            <span className="saved">💾 Sauvegarde auto {lastSaved ? lastSaved.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : "active"}</span>
            <Button onClick={exportData} variant="secondary">Exporter</Button>
            <label className="importLabel">
              Importer
              <input type="file" accept="application/json" onChange={(e) => e.target.files?.[0] && importData(e.target.files[0])} />
            </label>
          </div>
        </header>

        <nav className="tabs">
          {tabs.map(([key, label]) => (
            <button key={key} onClick={() => setTab(key)} className={tab === key ? "tab active" : "tab"}>
              {label}
            </button>
          ))}
        </nav>

        {prochainesAlertes.length > 0 && (
          <Card className="alertBox">
            <h2>Alertes à surveiller</h2>
            <div className="grid2">
              {prochainesAlertes.slice(0, 6).map((a) => {
                const d = daysUntil(a.date);
                return (
                  <div key={a.id} className="alertItem">
                    <strong>{a.titre}</strong>
                    <div>{formatDate(a.date)} · {d === 0 ? "Aujourd'hui" : d > 0 ? `Dans ${d} jour(s)` : `Il y a ${Math.abs(d)} jour(s)`}</div>
                    <p>{a.note}</p>
                  </div>
                );
              })}
            </div>
          </Card>
        )}

        {tab === "troupeau" && (
          <Section title="Troupeau" action={<Button onClick={addAnimal}>+ Ajouter un animal</Button>}>
            <input className="search" placeholder="Rechercher par numéro, nom, race, localisation..." value={query} onChange={(e) => setQuery(e.target.value)} />
            {filteredAnimaux.length === 0 ? <EmptyState text="Aucun animal pour le moment." /> : (
              <div className="list">
                {filteredAnimaux.map((a) => (
                  <Card key={a.id}>
                    <div className="formGrid">
                      <input placeholder="N° boucle" value={a.numero || ""} onChange={(e) => updateAnimal(a.id, "numero", e.target.value)} />
                      <input placeholder="Nom" value={a.nom || ""} onChange={(e) => updateAnimal(a.id, "nom", e.target.value)} />
                      <select value={a.categorie || "Brebis"} onChange={(e) => updateAnimal(a.id, "categorie", e.target.value)}>
                        <option>Brebis</option><option>Agnelle</option><option>Bélier</option><option>Agneau</option><option>Réforme</option>
                      </select>
                      <input placeholder="Race" value={a.race || ""} onChange={(e) => updateAnimal(a.id, "race", e.target.value)} />
                      <input type="date" value={a.dateNaissance || ""} onChange={(e) => updateAnimal(a.id, "dateNaissance", e.target.value)} />
                      <Button variant="danger" onClick={() => deleteAnimal(a.id)}>Supprimer</Button>
                      <input className="wide2" placeholder="Localisation / lot / parcelle" value={a.localisation || ""} onChange={(e) => updateAnimal(a.id, "localisation", e.target.value)} />
                      <textarea className="wide4" placeholder="Notes" value={a.notes || ""} onChange={(e) => updateAnimal(a.id, "notes", e.target.value)} />
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </Section>
        )}

        {tab === "sante" && (
          <Section title="Santé" action={<Button onClick={addSoin}>+ Ajouter un soin</Button>}>
            <ListEditor listName="soins" items={cleanData.soins} animaux={animaux} updateList={updateList} deleteFromList={deleteFromList} fields={["date", "animalId", "soin", "produit", "dose", "rappel", "notes"]} />
          </Section>
        )}

        {tab === "planning" && (
          <Section title="Planning et alertes" action={<Button onClick={addAlerte}>+ Ajouter une alerte</Button>}>
            {alertesAuto.length === 0 ? <EmptyState text="Aucune alerte pour le moment." /> : (
              <div className="list">
                {alertesAuto.map((a) => (
                  <Card key={a.id}>
                    <div className="rowBetween">
                      <div>
                        <strong>{a.titre || "Alerte sans titre"}</strong>
                        <div className="muted">{a.type} · {formatDate(a.date)} {a.auto ? "· automatique" : ""}</div>
                        <p>{a.note}</p>
                      </div>
                      {!a.auto && <Button variant="danger" onClick={() => deleteFromList("alertesManuelles", a.id)}>Supprimer</Button>}
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </Section>
        )}

        {tab === "reproduction" && (
          <Section title="Reproduction" action={<div className="inlineActions"><Button onClick={() => addSaillie("Monte naturelle")}>+ Ajouter une saillie</Button><Button onClick={addAgnelage} variant="secondary">+ Agnelage</Button></div>}>
            <div className="info">Dans chaque saillie, tu peux choisir le mode : <strong>Monte naturelle</strong> ou <strong>Éponge</strong>.</div>
            <h3>Saillies</h3>
            <ListEditor listName="saillies" items={cleanData.saillies} animaux={animaux} updateList={updateList} deleteFromList={deleteFromList} fields={["mode", "dateSaillie", "animalId", "belier", "notes"]} />
            <h3>Agnelages</h3>
            <ListEditor listName="agnelages" items={cleanData.agnelages} animaux={animaux} updateList={updateList} deleteFromList={deleteFromList} fields={["date", "animalId", "nbAgneaux", "vivants", "notes"]} />
          </Section>
        )}

        {tab === "lots" && (
          <Section title="Lots" action={<Button onClick={addLot}>+ Créer un lot</Button>}>
            {cleanData.lots.length === 0 ? <EmptyState text="Aucun lot pour le moment." /> : (
              <div className="list">
                {cleanData.lots.map((lot) => {
                  const selectedIds = Array.isArray(lot.animalIds) ? lot.animalIds : [];
                  const selectedAnimaux = animaux.filter((a) => selectedIds.includes(a.id));
                  return (
                    <Card key={lot.id}>
                      <div className="formGrid">
                        <input className="wide2" placeholder="Nom du lot" value={lot.nom || ""} onChange={(e) => updateLot(lot.id, "nom", e.target.value)} />
                        <input type="date" value={lot.dateCreation || ""} onChange={(e) => updateLot(lot.id, "dateCreation", e.target.value)} />
                        <Button variant="danger" onClick={() => deleteLot(lot.id)}>Supprimer lot</Button>
                        <textarea className="wide4" placeholder="Notes du lot" value={lot.notes || ""} onChange={(e) => updateLot(lot.id, "notes", e.target.value)} />
                      </div>

                      <div className="lotBox">
                        <strong>Animaux dans ce lot : {selectedAnimaux.length}</strong>
                        {selectedAnimaux.length === 0 ? <p className="muted">Aucun animal sélectionné.</p> : (
                          <div className="grid2">
                            {selectedAnimaux.map((a) => {
                              const terme = miseBasPrevueAnimal(a.id);
                              const d = daysUntil(terme);
                              return (
                                <div key={a.id} className="animalLot">
                                  <div className="rowBetween">
                                    <div>
                                      <strong>{animalName(a.id)}</strong>
                                      <div className="muted">Catégorie : {a.categorie || "—"}</div>
                                      <div className="muted">Mode : {derniereSaillieAnimal(a.id)?.mode || "—"}</div>
                                      <div className="muted">Saillie : {formatDate(derniereSaillieAnimal(a.id)?.dateSaillie)}</div>
                                      <div><strong>Mise bas prévue : {formatDate(terme)}</strong></div>
                                      <div className="muted">{d === null ? "Jours restants : —" : d >= 0 ? `Dans ${d} jour(s)` : `Dépassée de ${Math.abs(d)} jour(s)`}</div>
                                    </div>
                                    <Button variant="secondary" onClick={() => removeAnimalFromLot(lot.id, a.id)}>Retirer</Button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      <label className="fieldLabel">Ajouter un individu au lot</label>
                      <select value="" onChange={(e) => addAnimalToLot(lot.id, e.target.value)}>
                        <option value="">Choisir un animal à ajouter...</option>
                        {animaux.filter((a) => !selectedIds.includes(a.id)).map((a) => (
                          <option key={a.id} value={a.id}>
                            {animalName(a.id)} · {a.categorie || "—"} · Mise bas prévue : {formatDate(miseBasPrevueAnimal(a.id))}
                          </option>
                        ))}
                      </select>
                    </Card>
                  );
                })}
              </div>
            )}
          </Section>
        )}

        {tab === "localisation" && (
          <Section title="Localisation des lots">
            {animaux.length === 0 ? <EmptyState text="Ajoute d'abord des animaux dans l'onglet Troupeau." /> : (
              <div className="grid2">
                {animaux.map((a) => (
                  <Card key={a.id}>
                    <strong>{animalName(a.id)}</strong>
                    <input placeholder="Parcelle, bâtiment, lot..." value={a.localisation || ""} onChange={(e) => updateAnimal(a.id, "localisation", e.target.value)} />
                  </Card>
                ))}
              </div>
            )}
          </Section>
        )}

        <footer>Les données sont sauvegardées automatiquement sur cet appareil. Pense à exporter une sauvegarde de temps en temps.</footer>
      </div>
    </div>
  );
}

function Section({ title, action, children }) {
  return (
    <Card>
      <div className="sectionHeader">
        <h2>{title}</h2>
        {action}
      </div>
      {children}
    </Card>
  );
}

function ListEditor({ listName, items, animaux, updateList, deleteFromList, fields }) {
  const label = {
    date: "Date",
    dateSaillie: "Date de saillie",
    animalId: "Animal",
    soin: "Soin / problème",
    produit: "Produit",
    dose: "Dose",
    rappel: "Date de rappel",
    belier: "Bélier",
    nbAgneaux: "Nombre d'agneaux",
    vivants: "Vivants",
    mode: "Mode",
    notes: "Notes",
  };

  if (!items || items.length === 0) return <EmptyState text="Aucune donnée pour le moment." />;

  return (
    <div className="list">
      {items.map((item) => (
        <Card key={item.id}>
          <div className="formGrid">
            {fields.map((field) => {
              if (field === "mode") {
                return (
                  <select key={field} value={item[field] || "Monte naturelle"} onChange={(e) => updateList(listName, item.id, field, e.target.value)}>
                    <option>Monte naturelle</option>
                    <option>Éponge</option>
                  </select>
                );
              }

              if (field === "animalId") {
                return (
                  <select key={field} value={item[field] || ""} onChange={(e) => updateList(listName, item.id, field, e.target.value)}>
                    <option value="">Choisir animal</option>
                    {animaux.map((a) => (
                      <option key={a.id} value={a.id}>{a.numero || "Sans numéro"} {a.nom ? `- ${a.nom}` : ""}</option>
                    ))}
                  </select>
                );
              }

              if (field === "notes") {
                return <textarea key={field} className="wide4" placeholder={label[field]} value={item[field] || ""} onChange={(e) => updateList(listName, item.id, field, e.target.value)} />;
              }

              const isDate = field === "date" || field === "dateSaillie" || field === "rappel";
              return <input key={field} type={isDate ? "date" : "text"} placeholder={label[field]} value={item[field] || ""} onChange={(e) => updateList(listName, item.id, field, e.target.value)} />;
            })}
            <Button variant="danger" onClick={() => deleteFromList(listName, item.id)}>Supprimer</Button>
          </div>
        </Card>
      ))}
    </div>
  );
}
