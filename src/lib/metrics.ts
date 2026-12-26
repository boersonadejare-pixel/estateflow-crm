import { Data, Deal, Lead, LeadSource, LEAD_SOURCES } from "../types";
import { parseDate, pct, TODAY } from "./format";

const year = parseDate(TODAY).getFullYear();
export const monthLabels = (n: number) =>
  Array.from({ length: n }, (_, i) => new Date(year, parseDate(TODAY).getMonth() - n + 1 + i, 1).toLocaleDateString("en-GB", { month: "short" }));
const monthKeys = (n: number) =>
  Array.from({ length: n }, (_, i) => {
    const d = new Date(year, parseDate(TODAY).getMonth() - n + 1 + i, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  });

export const won = (deals: Deal[]) => deals.filter((d) => d.stage === "Closed Won");
export const openDeals = (deals: Deal[]) => deals.filter((d) => !d.stage.startsWith("Closed"));
export const sum = (deals: Deal[]) => deals.reduce((a, d) => a + d.value, 0);
export const monthlySales = (deals: Deal[], n: number) => monthKeys(n).map((k) => sum(won(deals).filter((d) => d.closedAt?.startsWith(k))));
export const monthlyLeads = (leads: Lead[], n: number) => monthKeys(n).map((k) => leads.filter((l) => l.createdAt.startsWith(k)).length);
export const monthlyConverted = (leads: Lead[], n: number) => monthKeys(n).map((k) => leads.filter((l) => l.createdAt.startsWith(k) && l.status === "Converted").length);
export const inRange = (date: string | undefined, n: number) => !!date && monthKeys(n).some((k) => date.startsWith(k));
export const conversion = (leads: Lead[]) => pct(leads.filter((l) => l.status === "Converted").length, leads.length);

export const bySource = (leads: Lead[]) =>
  LEAD_SOURCES.map((s: LeadSource) => {
    const all = leads.filter((l) => l.source === s);
    return { source: s, total: all.length, converted: all.filter((l) => l.status === "Converted").length, rate: conversion(all) };
  }).sort((a, b) => b.total - a.total);

export const agentStats = (data: Data, months = 12) =>
  data.agents.map((a) => {
    const deals = data.deals.filter((d) => d.agentId === a.id);
    const closed = won(deals).filter((d) => inRange(d.closedAt, months));
    const lost = deals.filter((d) => d.stage === "Closed Lost" && inRange(d.closedAt, months));
    const leads = data.leads.filter((l) => l.agentId === a.id && inRange(l.createdAt, months));
    return {
      agent: a, sales: sum(closed), closed: closed.length, winRate: pct(closed.length, closed.length + lost.length),
      leads: leads.length, conversion: conversion(leads), open: openDeals(deals).length, pipeline: sum(openDeals(deals)),
      listings: data.properties.filter((p) => p.agentId === a.id).length,
      attainment: pct(sum(closed), a.target * (months / 12)),
    };
  }).sort((a, b) => b.sales - a.sales);
