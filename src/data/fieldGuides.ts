import type chapters from './learning.json';

export type Guide = keyof typeof chapters;
type Course = [title: string, description: string, scene: string, wiki: string];

export const guides: Record<Guide, Course> = {
  bases: ['Getting started', 'From your first salvage run to a frontline delivery.', 'frontline_command', 'Community_Guides/Logistics_Quickstart'],
  start: ['War start', 'Pick a role and plan your first six refinery loads.', 'recon_partisan_ops', 'Refinery'],
  primo: ['Supplying a new spawn', 'Supply a new spawn in the first five minutes.', 'artillery_fire_control', 'Logistics'],
  guerre: ['Opening roles', 'Coordinate rear logistics, builders and front-line squads.', 'aerial_operation', 'Logistics'],
  farm: ['Gathering', 'Choose a field, a tool and a way home.', 'build_facilities', 'Resources'],
  production: ['Production', 'Choose between the Factory and mass production.', 'build_facilities', 'Production'],
  stocks: ['Stock management', 'Check reservability and prevent accidental public releases.', 'naval_logistics', 'Storage_Depot'],
  regles: ['11e stockpiles', 'Access, register and refresh a regiment reserve.', '11e_warden', 'Seaport'],
  transport: ['Transport', 'Match the load to the route and unloading equipment.', 'naval_logistics', 'Vehicles'],
  msup: ['Managing Msupps', 'Check upkeep, prioritise sites and plan the next delivery.', 'build_facilities', 'Maintenance_Supplies'],
  facilities: ['Facilities', 'Follow the materials chain from salvage to shells.', 'build_facilities', 'Facilities'],
  macro: ['Logistics planning', 'Turn an operation plan into production priorities.', 'artillery_fire_control', 'Community_Guides/Logistics'],
  outils: ['Tools and references', 'From checklist to Discord briefing with the Builder.', 'aerial_operation', 'Materials'],
};
