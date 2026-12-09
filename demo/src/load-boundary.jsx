import { Component } from 'react';

export default class LoadBoundary extends Component {
    state = { failed: false };
    static getDerivedStateFromError() { return { failed: true }; }
    componentDidCatch() { parent.postMessage({ type: 'desk-demo-load-error' }, location.origin); }
    render() { return this.state.failed ? <p role="alert">{this.props.message}</p> : this.props.children; }
}
