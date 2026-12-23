import { PROJECTS as DEFAULT_PROJECTS } from '../data/portfolio';

const DB_NAME = 'sujit-portfolio-cms';
const DB_VERSION = 1;
const STORE_NAME = 'kv';
const PROJECTS_KEY = 'projects';
const SETTINGS_KEY = 'settings';

export const DEFAULT_SETTINGS = {
  counterLabel: '4+',
};

function openDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Failed to open IndexedDB'));
  });
}

async function idbGet(key) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => db.close();
  });
}

async function idbSet(key, value) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(value, key);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export function normalizeProject(project, index = 0) {
  const pointsSource = Array.isArray(project.points)
    ? project.points
    : Array.isArray(project.deliverables)
      ? project.deliverables
      : [];

  return {
    id: project.id || `project-${Date.now()}-${index}`,
    title: (project.title || 'UNTITLED PROJECT').toString(),
    category: (project.category || 'DESIGN').toString(),
    date: (project.date || formatPortfolioDate(new Date())).toString(),
    image: (project.image || '').toString(),
    alt: (project.alt || `${project.title || 'Portfolio project'} showcase`).toString(),
    summary: (project.summary || '').toString(),
    points: pointsSource.map((item) => item.toString().trim()).filter(Boolean),
    deliverables: pointsSource.map((item) => item.toString().trim()).filter(Boolean),
    showPointsBelow: Boolean(project.showPointsBelow),
    published: project.published !== false,
    link: (project.link || '').toString().trim(),
  };
}

export function formatPortfolioDate(dateObj = new Date()) {
  const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  const month = months[dateObj.getMonth()];
  const day = String(dateObj.getDate()).padStart(2, '0');
  const year = dateObj.getFullYear();
  return `${month} ${day},${year}`;
}

export function getDefaultProjects() {
  return DEFAULT_PROJECTS.map((p, idx) => normalizeProject(p, idx));
}

export async function loadProjects() {
  try {
    const stored = await idbGet(PROJECTS_KEY);
    if (Array.isArray(stored) && stored.length > 0) {
      return stored.map((p, idx) => normalizeProject(p, idx));
    }
    if (Array.isArray(stored) && stored.length === 0) {
      return [];
    }
  } catch (err) {
    console.warn('CMS storage read failed, falling back to defaults:', err);
  }
  return getDefaultProjects();
}

export async function saveProjects(projects) {
  const normalized = projects.map((p, idx) => normalizeProject(p, idx));
  await idbSet(PROJECTS_KEY, normalized);
  return normalized;
}

export async function loadSettings() {
  try {
    const stored = await idbGet(SETTINGS_KEY);
    if (stored && typeof stored === 'object') {
      return { ...DEFAULT_SETTINGS, ...stored };
    }
  } catch (err) {
    console.warn('CMS settings read failed, falling back to defaults:', err);
  }
  return { ...DEFAULT_SETTINGS };
}

export async function saveSettings(settings) {
  const merged = { ...DEFAULT_SETTINGS, ...settings };
  await idbSet(SETTINGS_KEY, merged);
  return merged;
}

export async function resetCmsStore() {
  const defaults = getDefaultProjects();
  await idbSet(PROJECTS_KEY, defaults);
  await idbSet(SETTINGS_KEY, { ...DEFAULT_SETTINGS });
  return { projects: defaults, settings: { ...DEFAULT_SETTINGS } };
}

export function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

export function exportCmsJson(projects, settings) {
  const payload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    settings: { ...DEFAULT_SETTINGS, ...settings },
    projects: projects.map((p, idx) => normalizeProject(p, idx)),
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'sujit-portfolio-projects.json';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export async function importCmsJson(file) {
  const text = await file.text();
  const parsed = JSON.parse(text);
  const rawProjects = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.projects)
      ? parsed.projects
      : null;

  if (!rawProjects) {
    throw new Error('Invalid JSON file: expected a projects array.');
  }

  const projects = rawProjects.map((p, idx) => normalizeProject(p, idx));
  const settings = parsed?.settings && typeof parsed.settings === 'object'
    ? { ...DEFAULT_SETTINGS, ...parsed.settings }
    : { ...DEFAULT_SETTINGS };

  await idbSet(PROJECTS_KEY, projects);
  await idbSet(SETTINGS_KEY, settings);
  return { projects, settings };
}
