const messages: Record<string, string> = {
  'Invalid GPX coordinates': 'GPX 坐标无效',
  'GPX must contain at least two connected track points': 'GPX 至少需要两个连续轨迹点',
  'Choose two ordered track points': '请选择顺序正确的两个轨迹点',
  'Invalid frame timings': '帧耗时数据无效',
  'Invalid benchmark report': '基准报告无效',
  'Configurations differ': '报告配置不同，无法直接对比',
  'Incomplete frame timings': '逐帧耗时数据不完整',
  'At most two machines': '最多可对比两台机器',
  'WebCodecs unavailable': '浏览器不支持 WebCodecs',
  'VP8 encoding unavailable': '浏览器不支持 VP8 编码'
};
export function describeError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return messages[message] ?? message;
}
export const detailNames: Record<string, string> = { near: '近景', mid: '中景', far: '远景' };
export const reviewNames: Record<string, string> = { pending: '待验收', accepted: '通过', 'changes requested': '需要修改', 'changes-requested': '需要修改' };

type SceneTiming = {average: number; p95: number; renderer: string; rendering: string};
type MachineResult = {status: string; machine?: string; runs?: {timestamp: string | null; scenes: Record<string, SceneTiming>}[]};
export function formatMachineResults(result: {machines: MachineResult[]}) {
  const kinds: Record<string, string> = {hardware: '硬件渲染', software: '软件渲染', unknown: '未知'};
  return result.machines.map((machine, index) => {
    if (machine.status !== 'measured') return `机器 ${index + 1} · 尚未测量`;
    const lines = [`机器 ${index + 1} · ${machine.machine}`];
    for (const [i, run] of (machine.runs ?? []).entries()) {
      lines.push(`  第 ${i + 1} 次 · ${run.timestamp ?? '时间未知'}`);
      for (const [key, scene] of Object.entries(run.scenes)) {
        lines.push(`    ${key === 'm0' ? 'M0 粗模' : '重建场景'}：平均 ${scene.average.toFixed(3)} 毫秒，P95 ${scene.p95.toFixed(3)} 毫秒`);
        lines.push(`    ${kinds[scene.rendering] ?? '未知'} · ${scene.renderer}`);
      }
    }
    return lines.join('\n');
  }).join('\n\n');
}

export function formatOfflineResult(report: any) {
  const s = report.stagesMs, ms = (v: number | null) => v === null ? '未知' : `${v.toFixed(2)} 毫秒`;
  return [
    `${report.width} × ${report.height} · ${report.fps} 帧/秒 · ${report.frames} 帧 · VP8/IVF`,
    `渲染：${ms(s.render)}　读回：${ms(s.readback)}`,
    `编码：${ms(s.encoding)}　写入：${ms(s.disk)}`,
    `文件结构校验：${report.validation?.status === 'structure validated' ? '通过' : '未知'}`,
    `300 帧串行估算：${ms(report.estimate.totalMs)}`,
    '估算假设吞吐不变，未计初始化、复制、封装与下载。',
    `渲染器：${report.device.renderer}`
  ].join('\n');
}
