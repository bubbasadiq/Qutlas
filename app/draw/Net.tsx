'use client';

import { Component, ReactNode } from 'react';

// If a change ever breaks the drawing, the page stays up and the change can be taken back.
export default class Net extends Component<{ onBack: () => void; children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() { return { broken: true }; }
  render() {
    if (!this.state.broken) return this.props.children;
    return <div className="draw-studio"><div className="draw-nothing" role="alert"><p>That change could not be drawn.</p><button type="button" className="primary-button" onClick={() => { this.props.onBack(); this.setState({ broken: false }); }}>Take it back</button></div></div>;
  }
}
