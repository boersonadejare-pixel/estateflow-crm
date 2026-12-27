// Domain models. These mirror the tables we expect to design in the backend stage.
export type ID = string;

export const LEAD_STATUSES = ["New", "Contacted", "Qualified", "Nurturing", "Converted", "Lost"] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

export const LEAD_SOURCES = ["Website", "Referral", "Instagram", "Property Portal", "Walk-in", "WhatsApp"] as const;
export type LeadSource = (typeof LEAD_SOURCES)[number];

export const PROPERTY_TYPES = ["Apartment", "Detached Duplex", "Terrace", "Penthouse", "Commercial", "Land"] as const;
export type PropertyType = (typeof PROPERTY_TYPES)[number];

export const PROPERTY_STATUSES = ["Available", "Reserved", "Sold", "Let"] as const;
export type PropertyStatus = (typeof PROPERTY_STATUSES)[number];

export const DEAL_STAGES = ["New Opportunity", "Qualified", "Viewing Scheduled", "Negotiation", "Closed Won", "Closed Lost"] as const;
export type DealStage = (typeof DEAL_STAGES)[number];

export const APPOINTMENT_TYPES = ["Viewing", "Follow-up", "Meeting", "Call"] as const;
export type AppointmentType = (typeof APPOINTMENT_TYPES)[number];
export type AppointmentStatus = "Scheduled" | "Completed" | "Cancelled";

export const PRIORITIES = ["High", "Medium", "Low"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const CONTACT_TYPES = ["Buyer", "Seller", "Landlord", "Tenant", "Investor"] as const;
export type ContactType = (typeof CONTACT_TYPES)[number];

export interface Agent { id: ID; name: string; role: string; email: string; phone: string; area: string; target: number; joined: string; access?: "admin" | "agent" }
export interface Note { /** Written by the system, so it is not a contact with the lead. */ system?: boolean; date: string; text: string }
export interface Lead {
  id: ID; name: string; email: string; phone: string; source: LeadSource; status: LeadStatus;
  agentId: ID; contactId?: ID; propertyId?: ID; budget: number; interest?: PropertyType; location: string; createdAt: string; notes: Note[];
  /** Set by the database for website enquiries from a demonstration integration. */
  isTest?: boolean;
}
export interface Contact { id: ID; name: string; email: string; phone: string; type: ContactType; status: "Active" | "Inactive"; agentId: ID; company?: string; since: string }
export interface Property {
  id: ID; title: string; location: string; price: number; type: PropertyType; status: PropertyStatus; listing: "Sale" | "Rent";
  agentId: ID; beds: number; baths: number; area: number; views: number; enquiries: number; listedAt: string; image?: string; credit?: string; description: string;
}
export interface Deal { id: ID; title: string; client: string; contactId?: ID; propertyId: ID; agentId: ID; value: number; stage: DealStage; createdAt: string; expectedClose: string; closedAt?: string; stageChangedAt?: string }
export interface Appointment { id: ID; title: string; type: AppointmentType; date: string; time: string; duration: number; client: string; contactId?: ID; leadId?: ID; agentId: ID; propertyId?: ID; status: AppointmentStatus; notes?: string }
export interface Task { id: ID; title: string; due: string; priority: Priority; agentId: ID; related?: string; dealId?: ID; propertyId?: ID; done: boolean }
export interface Activity { id: ID; kind: "lead" | "deal" | "property" | "appointment" | "task" | "contact"; text: string; at: string }
export interface Notification { id: ID; title: string; body: string; at: string; read: boolean; link: string }
export interface Agency { name: string; email: string; phone: string; address: string; commission: number; emailAlerts: boolean; taskReminders: boolean; weeklyDigest: boolean }

/** The signed-in person. In demo mode this is a made-up administrator. */
export interface Me { id: ID; name: string; role: "admin" | "agent"; agencyId: ID }

export interface Data {
  agents: Agent[]; leads: Lead[]; contacts: Contact[]; properties: Property[]; deals: Deal[];
  appointments: Appointment[]; tasks: Task[]; activities: Activity[]; notifications: Notification[];
  agency: Agency; stageProbability: Record<DealStage, number>;
}
