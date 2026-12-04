import { useState } from "react";
import { useLocation } from "react-router";
import { replaceAddress } from "../address.js";
import { tableOf, optionOn, firstTicks, rowsPath, withParam, chosenFields } from "../report.js";
import { useRows } from "./useRows.js";
import { useZip } from "./useZip.js";
import { pairSourceOf } from "../pairSource.js";
import { buildCsv, today, downloadBlob } from "../reportFiles.js";

export function useReport(registry) {
  const { search } = useLocation();
  const tables = registry.report_tables;
  const table = tableOf(tables, search);
  const [ticks, setTicks] = useState(() => firstTicks(tables, registry.report_key));
  const rows = useRows(table.key, rowsPath(search, registry, table));
  const source = pairSourceOf(search);
  const zip = useZip({ registry, tables, search, source, load: rows.load });

  return {
    tables, table, rows, zip, source,
    idField: registry.report_key,
    ticks: ticks[table.key],
    option: optionOn(table, search),
    onTable: (key) => replaceAddress(withParam(search, "table", key === tables[0].key ? null : key)),
    onSource: (s) => replaceAddress(withParam(search, "pairs", s === "napair" ? null : s)),
    onOption: (on) => replaceAddress(withParam(search, table.option.key, on ? "1" : null)),
    onCsv: () => downloadBlob(new Blob([buildCsv(chosenFields(table, ticks[table.key]), rows.data.results)], { type: "text/csv;charset=utf-8" }),
                              `na3db_${table.key}_${today()}.csv`),
    onTick: (field, on) => setTicks((was) => ({
      ...was, [table.key]: on ? [...was[table.key], field] : was[table.key].filter((k) => k !== field),
    })),
  };
}
