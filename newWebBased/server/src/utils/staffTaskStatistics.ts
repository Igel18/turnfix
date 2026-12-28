type StaffTasks = {
  var_aufgabe: string | null;
  tfx_aufgaben: Array<{ tfx_aufgabentyp: { var_statistik_kategorie: string } | null }>;
  tfx_manuelle_aufgaben: Array<{ tfx_aufgabentyp: { var_statistik_kategorie: string } }>;
};

export function summarizeStaffTasks(staff: StaffTasks[]) {
  const counts = { total: 0, judge: 0, helper: 0, office: 0, other: 0, unclassified: 0 };
  const add = (value: string | null) => {
    counts.total++;
    if (value === 'judge' || value === 'helper' || value === 'office' || value === 'other') counts[value]++;
    else counts.unclassified++;
  };
  for (const member of staff) {
    if (member.var_aufgabe?.trim()) add(null);
    for (const task of member.tfx_aufgaben) add(task.tfx_aufgabentyp?.var_statistik_kategorie ?? null);
    for (const task of member.tfx_manuelle_aufgaben) add(task.tfx_aufgabentyp.var_statistik_kategorie);
  }
  return counts;
}
