function sortBodyMeasurements(rows) {
  return [...rows].sort((a,b) =>
    Date.parse(b.measured_at) - Date.parse(a.measured_at) || b.id.localeCompare(a.id));
}

async function loadBodyMeasurements(client, table, columns, profileId) {
  const rows = [];
  const pageSize = 100;
  for (let offset = 0; ; offset += pageSize) {
    const {data,error} = await client.from(table).select(columns).eq("profile_id",profileId)
      .order("measured_at",{ascending:false}).order("id").page(offset,pageSize);
    if (error) throw error;
    const page = data || [];
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}

function renderBodyMeasurements(container, rows, pendingIds = new Set()) {
  if (!rows.length) {
    container.innerHTML = '<p class="muted">Aún no hay mediciones registradas.</p>';
    return;
  }
  const number = new Intl.NumberFormat("es-UY",{maximumFractionDigits:1});
  const difference = new Intl.NumberFormat("es-UY",{maximumFractionDigits:1,signDisplay:"exceptZero"});
  const dateFormat = new Intl.DateTimeFormat("es-UY",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"});
  const timeFormat = new Intl.DateTimeFormat("es-UY",{hour:"2-digit",minute:"2-digit",timeZone:"America/Montevideo"});
  function measurementCell(row, previous, field, unit) {
    const value = Number(row[field]);
    const delta = previous ? Math.round((value - Number(previous[field])) * 10) / 10 : null;
    const change = delta === null ? "Primera medición" : delta === 0 ? "Sin cambio" : difference.format(delta) + " " + unit;
    return `<td><strong>${number.format(value)} ${unit}</strong><small>${change}</small></td>`;
  }
  const sorted = sortBodyMeasurements(rows);
  container.innerHTML = `
    <table class="body-measurements">
      <caption>Cambio respecto a la medición anterior. Hora de Uruguay.</caption>
      <thead><tr><th scope="col">Fecha</th><th scope="col">Peso</th><th scope="col">Altura</th></tr></thead>
      <tbody>${sorted.map((row,index)=>{
        const date = dateFormat.format(new Date(row.measured_on+"T12:00:00Z"));
        const time = timeFormat.format(new Date(row.measured_at));
        const pending = pendingIds.has(row.id) ? " · Pendiente" : "";
        const previous = sorted[index+1];
        return `<tr><th scope="row">${date}<small>${time}${pending}</small></th>
          ${measurementCell(row,previous,"weight_kg","kg")}${measurementCell(row,previous,"height_cm","cm")}</tr>`;
      }).join("")}</tbody>
    </table>`;
}
