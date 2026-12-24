export function summarize(times) {
  if (!Array.isArray(times) || !times.length || times.some(t => !Number.isFinite(t) || t < 0)) throw new Error('Invalid frame timings');
  const sorted = [...times].sort((a,b) => a-b);
  return { average: times.reduce((a,b) => a+b, 0) / times.length, p95: sorted[Math.ceil(times.length * .95)-1] };
}
function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).sort(([a],[b]) => a.localeCompare(b)).map(([k,v]) => [k, stable(v)]));
  return value;
}
export function compareReports(reports) {
  const machines = [];
  let signature;
  for (const r of reports) {
    if (r.protocol !== 'fixed-v1' || !r.config || !r.scenes?.m0 || !r.scenes?.reconstructed) throw new Error('Invalid benchmark report');
    const current = JSON.stringify(stable([r.protocol, r.config]));
    if (signature && signature !== current) throw new Error('Configurations differ');
    signature = current;
    const scenes = Object.fromEntries(['m0','reconstructed'].map(key => {
      const scene = r.scenes[key];
      if (r.config.frames && scene.frameTimingsMs?.length !== r.config.frames) throw new Error('Incomplete frame timings');
      return [key, { ...summarize(scene.frameTimingsMs), renderer: scene.renderer ?? 'unknown', rendering: renderingKind(scene.renderer ?? '') }];
    }));
    const name = r.machine || 'unlabelled';
    let machine = machines.find(m => m.machine === name);
    if (!machine) {
      if (machines.length === 2) throw new Error('At most two machines');
      machine = {status:'measured', machine:name, scenes, runs:[]};
      machines.push(machine);
    }
    machine.runs.push({timestamp:r.timestamp ?? null, scenes});
  }
  while (machines.length < 2) machines.push({status:'unmeasured'});
  return { machines };
}
export function renderingKind(renderer) {
  if (/swiftshader|llvmpipe|software|softpipe|swrast|warp/i.test(renderer)) return 'software';
  if (/nvidia|geforce|radeon|intel.*(graphics|iris|uhd|arc)|apple (m[0-9]|gpu)/i.test(renderer)) return 'hardware';
  return 'unknown';
}
