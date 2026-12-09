export function isSlowConnection(connection = globalThis.navigator?.connection) {
    return Boolean(connection?.saveData || ['slow-2g', '2g', '3g'].includes(connection?.effectiveType) || (connection?.downlink > 0 && connection.downlink < 1.5));
}
