import React, { useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';

const customStyles = {
  body: {
    fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    backgroundColor: '#F4F5F7',
    color: '#111827',
    fontSize: '13px',
    lineHeight: '1.5',
    WebkitFontSmoothing: 'antialiased',
    height: '100vh',
    overflow: 'hidden',
    display: 'flex',
    flexDirection: 'column',
  },
  topBar: {
    backgroundColor: '#FFFFFF',
    borderBottom: '1px solid #E5E7EB',
    height: '56px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '0 24px',
    flexShrink: 0,
  },
  mainContainer: {
    flex: 1,
    overflowY: 'auto',
    padding: '24px',
  },
  layoutGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(12, 1fr)',
    gap: '20px',
    maxWidth: '1600px',
    margin: '0 auto',
  },
  centerPanel: {
    gridColumn: 'span 8',
    display: 'flex',
    flexDirection: 'column',
    gap: '24px',
  },
  rightPanel: {
    gridColumn: 'span 4',
    display: 'flex',
    flexDirection: 'column',
    gap: '24px',
  },
  card: {
    backgroundColor: '#FFFFFF',
    border: '1px solid #E5E7EB',
    borderRadius: '8px',
    boxShadow: '0 1px 2px 0 rgba(0, 0, 0, 0.02)',
  },
  cardHeader: {
    padding: '16px 20px',
    borderBottom: '1px solid #E5E7EB',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardTitle: {
    fontSize: '14px',
    fontWeight: '600',
    color: '#111827',
  },
  brandSection: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
  },
  brandLogo: {
    fontWeight: '600',
    fontSize: '15px',
    color: '#003883',
    letterSpacing: '-0.01em',
  },
  dividerVertical: {
    width: '1px',
    height: '20px',
    backgroundColor: '#E5E7EB',
  },
  envBadge: {
    backgroundColor: '#EFF6FF',
    color: '#003883',
    padding: '4px 10px',
    borderRadius: '8px',
    fontSize: '12px',
    fontWeight: '500',
    border: '1px solid #D1E4FF',
  },
  userSection: {
    display: 'flex',
    alignItems: 'center',
    gap: '16px',
  },
  userInfo: {
    textAlign: 'right',
    display: 'flex',
    flexDirection: 'column',
  },
  userName: {
    fontWeight: '500',
    fontSize: '13px',
  },
  userRole: {
    color: '#4B5563',
    fontSize: '11px',
  },
  kpiGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(3, 1fr)',
    gap: '16px',
  },
  kpiCard: {
    padding: '20px',
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
  },
  kpiTop: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  kpiIcon: {
    color: '#4B5563',
    width: '20px',
    height: '20px',
  },
  trendBadge: {
    display: 'flex',
    alignItems: 'center',
    gap: '4px',
    fontSize: '12px',
    fontWeight: '500',
  },
  trendUp: { color: '#22C55E' },
  trendDown: { color: '#EF4444' },
  kpiValueBlock: {
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
  },
  kpiValue: {
    fontSize: '24px',
    fontWeight: '600',
    letterSpacing: '-0.02em',
    color: '#111827',
  },
  kpiLabel: {
    fontSize: '13px',
    color: '#4B5563',
  },
  agentGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(2, 1fr)',
    gap: '16px',
  },
  agentCard: {
    padding: '20px',
    display: 'flex',
    flexDirection: 'column',
    gap: '16px',
  },
  agentHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  agentTitleBlock: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
  },
  agentIconBg: {
    width: '36px',
    height: '36px',
    borderRadius: '8px',
    backgroundColor: '#F4F5F7',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: '#003883',
  },
  agentName: {
    fontWeight: '600',
    fontSize: '14px',
  },
  agentDesc: {
    color: '#4B5563',
    fontSize: '13px',
    lineHeight: '1.4',
  },
  statusChip: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    padding: '4px 8px',
    borderRadius: '4px',
    fontSize: '12px',
    fontWeight: '500',
  },
  statusDot: {
    width: '6px',
    height: '6px',
    borderRadius: '50%',
  },
  statusOnline: { backgroundColor: '#F0FDF4', color: '#166534' },
  statusOnlineDot: { backgroundColor: '#22C55E' },
  statusDegraded: { backgroundColor: '#FFF7ED', color: '#9A3412' },
  statusDegradedDot: { backgroundColor: '#EE7D11' },
  agentStats: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: '12px',
    paddingTop: '16px',
    borderTop: '1px solid #E5E7EB',
  },
  statItem: {
    display: 'flex',
    flexDirection: 'column',
    gap: '2px',
  },
  statLabel: {
    fontSize: '11px',
    color: '#9CA3AF',
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
  },
  statValue: {
    fontSize: '13px',
    fontWeight: '500',
    color: '#111827',
  },
  queueList: {
    padding: '8px 0',
  },
  queueItem: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '10px 20px',
    borderBottom: '1px solid #E5E7EB',
  },
  queueLabel: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    fontWeight: '500',
    color: '#111827',
  },
  queueIndicator: {
    width: '8px',
    height: '8px',
    borderRadius: '50%',
  },
  queueCount: {
    fontVariantNumeric: 'tabular-nums',
    fontWeight: '600',
  },
  feedFilters: {
    display: 'flex',
    gap: '16px',
    padding: '0 20px',
    borderBottom: '1px solid #E5E7EB',
    backgroundColor: '#FAFAFA',
  },
  filterTabActive: {
    padding: '12px 0',
    fontSize: '13px',
    fontWeight: '500',
    color: '#003883',
    cursor: 'pointer',
    borderBottom: '2px solid #003883',
  },
  filterTabInactive: {
    padding: '12px 0',
    fontSize: '13px',
    fontWeight: '500',
    color: '#4B5563',
    cursor: 'pointer',
    borderBottom: '2px solid transparent',
  },
  feedList: {
    display: 'flex',
    flexDirection: 'column',
    overflowY: 'auto',
  },
  feedItem: {
    display: 'flex',
    gap: '12px',
    padding: '16px 20px',
    borderBottom: '1px solid #E5E7EB',
  },
  feedIcon: {
    width: '28px',
    height: '28px',
    borderRadius: '50%',
    backgroundColor: '#F4F5F7',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: '#4B5563',
    flexShrink: 0,
  },
  feedIconBlue: {
    width: '28px',
    height: '28px',
    borderRadius: '50%',
    backgroundColor: '#EFF6FF',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: '#003883',
    flexShrink: 0,
  },
  feedIconOrange: {
    width: '28px',
    height: '28px',
    borderRadius: '50%',
    backgroundColor: '#FFF7ED',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: '#EE7D11',
    flexShrink: 0,
  },
  feedContent: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
  },
  feedText: {
    fontSize: '13px',
    color: '#111827',
  },
  feedMeta: {
    fontSize: '12px',
    color: '#4B5563',
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
  },
  feedTime: {
    fontSize: '12px',
    color: '#9CA3AF',
    flexShrink: 0,
    fontVariantNumeric: 'tabular-nums',
  },
};

const TopBar = ({ onSignOut }) => (
  <header style={customStyles.topBar}>
    <div style={customStyles.brandSection}>
      <div style={customStyles.brandLogo}>Eurofins Logistics</div>
      <div style={customStyles.dividerVertical}></div>
      <span style={{ color: '#4B5563', fontSize: '13px', fontWeight: '500' }}>Mailbox: </span>
      <span style={{ fontWeight: '500' }}>EU-Global-Ops</span>
    </div>
    <div style={customStyles.userSection}>
      <div style={customStyles.envBadge}>Production Environment</div>
      <div style={customStyles.dividerVertical}></div>
      <div style={customStyles.userInfo}>
        <span style={customStyles.userName}>Sarah Jenkins</span>
        <span style={customStyles.userRole}>Operations Lead</span>
      </div>
      <button
        onClick={onSignOut}
        style={{ background: 'none', border: 'none', color: '#4B5563', fontSize: '13px', fontWeight: '500', cursor: 'pointer', padding: '6px 12px', borderRadius: '4px' }}
        onMouseEnter={e => { e.currentTarget.style.backgroundColor = '#F4F5F7'; e.currentTarget.style.color = '#111827'; }}
        onMouseLeave={e => { e.currentTarget.style.backgroundColor = 'transparent'; e.currentTarget.style.color = '#4B5563'; }}
      >
        Sign out
      </button>
    </div>
  </header>
);

const TrendUp = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <polyline points="23 6 13.5 15.5 8.5 10.5 1 18"></polyline>
    <polyline points="17 6 23 6 23 12"></polyline>
  </svg>
);

const TrendDown = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <polyline points="23 18 13.5 8.5 8.5 13.5 1 6"></polyline>
    <polyline points="17 18 23 18 23 12"></polyline>
  </svg>
);

const KpiCard = ({ icon, trendDir, trendVal, value, label, iconStyle }) => (
  <div style={{ ...customStyles.card, ...customStyles.kpiCard }}>
    <div style={customStyles.kpiTop}>
      <div style={{ ...customStyles.kpiIcon, ...(iconStyle || {}) }}>{icon}</div>
      <div style={{ ...customStyles.trendBadge, ...(trendDir === 'up' ? customStyles.trendUp : trendDir === 'down' ? customStyles.trendDown : { color: '#9CA3AF' }) }}>
        {trendDir === 'up' && <TrendUp />}
        {trendDir === 'down' && <TrendDown />}
        {trendVal}
      </div>
    </div>
    <div style={customStyles.kpiValueBlock}>
      <span style={customStyles.kpiValue}>{value}</span>
      <span style={customStyles.kpiLabel}>{label}</span>
    </div>
  </div>
);

const StatusChip = ({ status }) => {
  if (status === 'online') {
    return (
      <div style={{ ...customStyles.statusChip, ...customStyles.statusOnline }}>
        <div style={{ ...customStyles.statusDot, ...customStyles.statusOnlineDot }}></div>
        Online
      </div>
    );
  }
  if (status === 'degraded') {
    return (
      <div style={{ ...customStyles.statusChip, ...customStyles.statusDegraded }}>
        <div style={{ ...customStyles.statusDot, ...customStyles.statusDegradedDot }}></div>
        Degraded
      </div>
    );
  }
  return null;
};

const AgentCard = ({ icon, name, status, desc, stat1Label, stat1Value, stat2Label, stat2Value, onOpenWorkspace }) => (
  <div style={{ ...customStyles.card, ...customStyles.agentCard }}>
    <div style={customStyles.agentHeader}>
      <div style={customStyles.agentTitleBlock}>
        <div style={customStyles.agentIconBg}>{icon}</div>
        <span style={customStyles.agentName}>{name}</span>
      </div>
      <StatusChip status={status} />
    </div>
    <p style={customStyles.agentDesc}>{desc}</p>
    <div style={customStyles.agentStats}>
      <div style={customStyles.statItem}>
        <span style={customStyles.statLabel}>{stat1Label}</span>
        <span style={customStyles.statValue}>{stat1Value}</span>
      </div>
      <div style={customStyles.statItem}>
        <span style={customStyles.statLabel}>{stat2Label}</span>
        <span style={customStyles.statValue}>{stat2Value}</span>
      </div>
    </div>
    <button
      onClick={onOpenWorkspace}
      style={{ backgroundColor: '#003883', color: 'white', border: 'none', padding: '8px 16px', borderRadius: '4px', fontSize: '13px', fontWeight: '500', cursor: 'pointer', width: '100%' }}
      onMouseEnter={e => { e.currentTarget.style.opacity = '0.9'; }}
      onMouseLeave={e => { e.currentTarget.style.opacity = '1'; }}
    >
      Open Workspace
    </button>
  </div>
);

const QueueSnapshot = () => (
  <div style={customStyles.card}>
    <div style={customStyles.cardHeader}>
      <span style={customStyles.cardTitle}>Queue Snapshot</span>
    </div>
    <div style={customStyles.queueList}>
      {[
        { color: '#003883', label: 'Assigned to me', count: '24', countStyle: {} },
        { color: '#9CA3AF', label: 'Unassigned', count: '156', countStyle: {} },
        { color: '#EF4444', label: 'Flagged', count: '8', countStyle: { color: '#991B1B' } },
        { color: '#EE7D11', label: 'Needs manual response', count: '12', countStyle: { color: '#9A3412' } },
      ].map((item, idx, arr) => (
        <div key={item.label} style={{ ...customStyles.queueItem, ...(idx === arr.length - 1 ? { borderBottom: 'none' } : {}) }}>
          <div style={customStyles.queueLabel}>
            <div style={{ ...customStyles.queueIndicator, backgroundColor: item.color }}></div>
            {item.label}
          </div>
          <span style={{ ...customStyles.queueCount, ...item.countStyle }}>{item.count}</span>
        </div>
      ))}
    </div>
  </div>
);

const ActivityFeed = ({ activeTab, onTabChange }) => {
  const tabs = ['My Activity', 'Team', 'All'];

  const feedItems = [
    {
      iconType: 'blue',
      icon: (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
          <polyline points="14 2 14 8 20 8"></polyline>
          <line x1="16" y1="13" x2="8" y2="13"></line>
          <line x1="16" y1="17" x2="8" y2="17"></line>
          <polyline points="10 9 9 9 8 9"></polyline>
        </svg>
      ),
      text: <span><b>EmailAgent</b> generated draft response for <b>REQ-9921</b></span>,
      meta: 'Confidence: 94%',
      time: '2m',
    },
    {
      iconType: 'default',
      icon: (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <line x1="22" y1="2" x2="11" y2="13"></line>
          <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
        </svg>
      ),
      text: <span>You sent reply to <b>Acme Corp Lab Results</b></span>,
      meta: 'Thread updated',
      time: '15m',
    },
    {
      iconType: 'orange',
      icon: (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"></path>
          <line x1="4" y1="22" x2="4" y2="15"></line>
        </svg>
      ),
      text: <span><b>Orchestrator</b> flagged <b>Invoice discrepancy #442</b></span>,
      meta: 'Reason: Value mismatch',
      time: '1h',
    },
    {
      iconType: 'default',
      icon: (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <polyline points="15 14 20 9 15 4"></polyline>
          <path d="M4 20v-7a4 4 0 0 1 4-4h12"></path>
        </svg>
      ),
      text: <span>You forwarded <b>Urgent sample recall</b> to Tier 2</span>,
      meta: 'Assigned to: M. Davis',
      time: '2h',
    },
  ];

  const getIconStyle = (type) => {
    if (type === 'blue') return customStyles.feedIconBlue;
    if (type === 'orange') return customStyles.feedIconOrange;
    return customStyles.feedIcon;
  };

  return (
    <div style={{ ...customStyles.card, flex: 1, display: 'flex', flexDirection: 'column' }}>
      <div style={{ ...customStyles.cardHeader, borderBottom: 'none', paddingBottom: '8px' }}>
        <span style={customStyles.cardTitle}>Activity Feed</span>
      </div>
      <div style={customStyles.feedFilters}>
        {tabs.map(tab => (
          <div
            key={tab}
            onClick={() => onTabChange(tab)}
            style={activeTab === tab ? customStyles.filterTabActive : customStyles.filterTabInactive}
          >
            {tab}
          </div>
        ))}
      </div>
      <div style={customStyles.feedList}>
        {feedItems.map((item, idx, arr) => (
          <div key={idx} style={{ ...customStyles.feedItem, ...(idx === arr.length - 1 ? { borderBottom: 'none' } : {}) }}>
            <div style={getIconStyle(item.iconType)}>{item.icon}</div>
            <div style={customStyles.feedContent}>
              <span style={customStyles.feedText}>{item.text}</span>
              <div style={customStyles.feedMeta}>{item.meta}</div>
            </div>
            <span style={customStyles.feedTime}>{item.time}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

const Dashboard = () => {
  const [activeTab, setActiveTab] = useState('My Activity');
  const [workspaceModal, setWorkspaceModal] = useState(null);

  const kpis = [
    {
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: '20px', height: '20px' }}>
          <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"></path>
          <polyline points="22,6 12,13 2,6"></polyline>
        </svg>
      ),
      trendDir: 'down', trendVal: '12%', value: '142', label: 'My open emails',
    },
    {
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: '20px', height: '20px' }}>
          <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
          <polyline points="22 4 12 14.01 9 11.01"></polyline>
        </svg>
      ),
      trendDir: 'up', trendVal: '8%', value: '328', label: 'Processed today',
    },
    {
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: '20px', height: '20px' }}>
          <circle cx="12" cy="12" r="10"></circle>
          <polyline points="12 6 12 12 16 14"></polyline>
        </svg>
      ),
      trendDir: 'up', trendVal: '1.2h', value: '2.4h', label: 'Average response time',
    },
    {
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: '20px', height: '20px' }}>
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
          <polyline points="14 2 14 8 20 8"></polyline>
          <line x1="16" y1="13" x2="8" y2="13"></line>
          <line x1="16" y1="17" x2="8" y2="17"></line>
          <polyline points="10 9 9 9 8 9"></polyline>
        </svg>
      ),
      trendDir: 'up', trendVal: '2%', value: '94.2%', label: 'Draft generation success',
    },
    {
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: '20px', height: '20px', color: '#003883' }}>
          <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon>
        </svg>
      ),
      trendDir: 'none', trendVal: '-', value: '1.2M', label: 'Tokens used today',
      iconStyle: { color: '#003883' },
    },
    {
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: '20px', height: '20px', color: '#EE7D11' }}>
          <line x1="12" y1="1" x2="12" y2="23"></line>
          <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"></path>
        </svg>
      ),
      trendDir: 'up', trendVal: '$12', value: '$142.50', label: 'Estimated spend today',
      iconStyle: { color: '#EE7D11' },
    },
  ];

  const agents = [
    {
      name: 'LabDataAgent',
      status: 'online',
      desc: 'Extracts structured test results and sample IDs from incoming laboratory PDF reports.',
      stat1Label: 'Last Run',
      stat1Value: '2 mins ago',
      stat2Label: 'Processed Today',
      stat2Value: '1,402 docs',
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="11" width="18" height="10" rx="2"></rect>
          <circle cx="12" cy="5" r="2"></circle>
          <path d="M12 7v4"></path>
          <line x1="8" y1="16" x2="8" y2="16"></line>
          <line x1="16" y1="16" x2="16" y2="16"></line>
        </svg>
      ),
    },
    {
      name: 'EmailAgent',
      status: 'degraded',
      desc: 'Classifies incoming customer emails, extracts intent, and drafts initial responses.',
      stat1Label: 'Last Run',
      stat1Value: 'Just now',
      stat2Label: 'Confidence Avg',
      stat2Value: '88.5%',
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"></path>
          <polyline points="22,6 12,13 2,6"></polyline>
        </svg>
      ),
    },
    {
      name: 'Orchestrator',
      status: 'online',
      desc: 'Routes tasks between specialized agents and flags low-confidence items for human review.',
      stat1Label: 'Last Run',
      stat1Value: 'Continuous',
      stat2Label: 'Routed Today',
      stat2Value: '4,192 tasks',
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="18" cy="18" r="3"></circle>
          <circle cx="6" cy="6" r="3"></circle>
          <path d="M13 6h3a2 2 0 0 1 2 2v7"></path>
          <line x1="6" y1="9" x2="6" y2="21"></line>
        </svg>
      ),
    },
  ];

  return (
    <div style={customStyles.mainContainer}>
      {workspaceModal && (
        <div
          onClick={() => setWorkspaceModal(null)}
          style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.4)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{ backgroundColor: '#fff', borderRadius: '8px', padding: '32px', width: '400px', boxShadow: '0 10px 25px rgba(0,0,0,0.15)' }}
          >
            <h2 style={{ fontSize: '16px', fontWeight: '600', marginBottom: '12px', color: '#111827' }}>{workspaceModal} Workspace</h2>
            <p style={{ color: '#4B5563', fontSize: '13px', marginBottom: '24px' }}>Opening workspace for {workspaceModal}. Full workspace view would load here.</p>
            <button
              onClick={() => setWorkspaceModal(null)}
              style={{ backgroundColor: '#003883', color: 'white', border: 'none', padding: '8px 16px', borderRadius: '4px', fontSize: '13px', fontWeight: '500', cursor: 'pointer' }}
            >
              Close
            </button>
          </div>
        </div>
      )}

      <div style={customStyles.layoutGrid}>
        <main style={customStyles.centerPanel}>
          <div style={customStyles.kpiGrid}>
            {kpis.map((kpi, idx) => (
              <KpiCard
                key={idx}
                icon={kpi.icon}
                trendDir={kpi.trendDir}
                trendVal={kpi.trendVal}
                value={kpi.value}
                label={kpi.label}
                iconStyle={kpi.iconStyle}
              />
            ))}
          </div>

          <div>
            <h2 style={{ ...customStyles.cardTitle, marginBottom: '16px' }}>Active Agents</h2>
            <div style={customStyles.agentGrid}>
              {agents.map((agent) => (
                <AgentCard
                  key={agent.name}
                  icon={agent.icon}
                  name={agent.name}
                  status={agent.status}
                  desc={agent.desc}
                  stat1Label={agent.stat1Label}
                  stat1Value={agent.stat1Value}
                  stat2Label={agent.stat2Label}
                  stat2Value={agent.stat2Value}
                  onOpenWorkspace={() => setWorkspaceModal(agent.name)}
                />
              ))}
            </div>
          </div>
        </main>

        <aside style={customStyles.rightPanel}>
          <QueueSnapshot />
          <ActivityFeed activeTab={activeTab} onTabChange={setActiveTab} />
        </aside>
      </div>
    </div>
  );
};

const App = () => {
  useEffect(() => {
    const style = document.createElement('style');
    style.textContent = `
      @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&display=swap');
      * { box-sizing: border-box; margin: 0; padding: 0; }
      html, body, #root { height: 100%; }
      svg { display: block; }
      b { font-weight: 500; }
    `;
    document.head.appendChild(style);
    return () => document.head.removeChild(style);
  }, []);

  const [signedOut, setSignedOut] = useState(false);

  if (signedOut) {
    return (
      <div style={{ ...customStyles.body, alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ ...customStyles.brandLogo, fontSize: '20px', marginBottom: '12px' }}>Eurofins Logistics</div>
          <p style={{ color: '#4B5563', marginBottom: '20px' }}>You have been signed out.</p>
          <button
            onClick={() => setSignedOut(false)}
            style={{ backgroundColor: '#003883', color: 'white', border: 'none', padding: '10px 24px', borderRadius: '4px', fontSize: '13px', fontWeight: '500', cursor: 'pointer' }}
          >
            Sign back in
          </button>
        </div>
      </div>
    );
  }

  return (
    <Router basename="/">
      <div style={customStyles.body}>
        <TopBar onSignOut={() => setSignedOut(true)} />
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="*" element={<Dashboard />} />
        </Routes>
      </div>
    </Router>
  );
};

export default App;