export function reportExperimentEvent(event, strategy) {
    if (parent !== window) parent.postMessage({ type: 'desk-demo-analytics', event, template: ['simple', '5mv', 'random'].includes(strategy) ? strategy : 'custom' }, location.origin);
}
