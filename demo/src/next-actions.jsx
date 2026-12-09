export default function NextActions({ text, onEdit }) {
    return <section className="result-next"><h3>{text('nextTitle')}</h3><button type="button" onClick={onEdit}>{text('editAgain')}</button><a data-analytics-event="download_desktop" href="https://github.com/kay-ou/SimTradeDesk/releases/latest" target="_blank" rel="noopener noreferrer">{text('downloadDesk')}</a><a data-analytics-event="open_docs" href="https://github.com/kay-ou/SimTradeLab#-quick-start" target="_blank" rel="noopener noreferrer">{text('pythonExample')}</a></section>;
}
