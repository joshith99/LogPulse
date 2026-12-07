
import { useEffect, useMemo, useState } from 'react'
import Papa from 'papaparse'
import './App.css'

function getValue(row, names) {
  for (const name of names) {
    const key = Object.keys(row || {}).find(
      item => item.toLowerCase() === name.toLowerCase()
    )

    if (key && row[key] !== undefined && row[key] !== '') {
      return row[key]
    }
  }

  return 'N/A'
}

function TrendChart({ title, data, field, color }) {
  const values = data.map(item => Number(item[field]) || 0)
  const maxValue = Math.max(...values, 1)

  return (
    <div className="panel trend-panel">
      <div className="panel-heading">
        <div>
          <h3>{title}</h3>
          <p>Based on metrics.json</p>
        </div>
        <span className="small-tag">Timeline</span>
      </div>

      <div className="chart">
        {data.map((item, index) => (
          <div className="bar-column" key={index}>
            <div
              className="bar"
              style={{
                height: `${Math.max(
                  ((Number(item[field]) || 0) / maxValue) * 100,
                  2
                )}%`,
                background: color
              }}
              title={String(item[field] ?? 0)}
            />

            <span>
              {new Date(item.window_start).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit'
              })}
            </span>
          </div>
        ))}

        {data.length === 0 && <p>No data available.</p>}
      </div>
    </div>
  )
}

function App() {
  const [activePage, setActivePage] = useState('Dashboard')
  const [metrics, setMetrics] = useState([])
  const [anomalies, setAnomalies] = useState([])
  const [logs, setLogs] = useState([])
  const [selectedService, setSelectedService] = useState('all')
  const [searchText, setSearchText] = useState('')
  const [levelFilter, setLevelFilter] = useState('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    async function loadData() {
      try {
        const [metricsResponse, anomaliesResponse, csvResponse] =
          await Promise.all([
            fetch('/data/metrics.json'),
            fetch('/data/anomalies.json'),
            fetch('/data/OpenStack_2k.log_structured.csv')
          ])

        if (!metricsResponse.ok || !anomaliesResponse.ok || !csvResponse.ok) {
          throw new Error('Unable to load dashboard data. Check your files.')
        }

        const metricsData = await metricsResponse.json()
        const anomaliesData = await anomaliesResponse.json()
        const csvText = await csvResponse.text()

        if (!Array.isArray(metricsData) || !Array.isArray(anomaliesData)) {
          throw new Error('JSON files must contain arrays.')
        }

        const parsedCSV = Papa.parse(csvText, {
          header: true,
          skipEmptyLines: true
        })

        setMetrics(metricsData)
        setAnomalies(anomaliesData)
        setLogs(parsedCSV.data)
        setError('')
      } catch (err) {
        setError(err.message)
      } finally {
        setLoading(false)
      }
    }

    loadData()
  }, [])

  const serviceNames = useMemo(() => {
    const names = logs.map(log =>
      getValue(log, ['Component', 'Service', 'service'])
    )

    return [...new Set(names.filter(name => name !== 'N/A'))].sort()
  }, [logs])

  const filteredMetrics = metrics.filter(item =>
    selectedService === 'all' || item.service === selectedService
  )

  const filteredAnomalies = anomalies.filter(item =>
    selectedService === 'all' || item.service === selectedService
  )

  const totalLogs = filteredMetrics.reduce(
    (sum, item) => sum + (Number(item.total) || 0), 0
  )

  const totalErrors = filteredMetrics.reduce(
    (sum, item) => sum + (Number(item.error_count) || 0), 0
  )

  const totalWarnings = filteredMetrics.reduce(
    (sum, item) => sum + (Number(item.warning_count) || 0), 0
  )

  const filteredLogRows = logs.filter(log => {
    const component = getValue(log, ['Component', 'Service', 'service'])
    const level = getValue(log, ['Level', 'level'])

    const matchesService =
      selectedService === 'all' || component === selectedService

    const matchesLevel =
      levelFilter === 'all' || level.toUpperCase() === levelFilter

    const matchesSearch = Object.values(log).some(value =>
      String(value).toLowerCase().includes(searchText.toLowerCase())
    )

    return matchesService && matchesLevel && matchesSearch
  })

  const serviceCounts = logs.reduce((result, log) => {
    const name = getValue(log, ['Component', 'Service', 'service'])

    if (name !== 'N/A') {
      result[name] = (result[name] || 0) + 1
    }

    return result
  }, {})

  const sortedServices = Object.entries(serviceCounts)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)

  if (loading) {
    return <div className="loading">Loading LogPulse dashboard...</div>
  }

  const navigation = [
    { name: 'Dashboard', icon: '▦' },
    { name: 'Log Explorer', icon: '◉' },
    { name: 'Anomalies', icon: '⚠' },
    { name: 'Services', icon: '▤' }
  ]

  return (
    <div className="dashboard">
      <aside className="sidebar">
        <h2>⚡ LogPulse</h2>
        <p className="side-label">MONITORING</p>

        {navigation.map(item => (
          <div
            key={item.name}
            className={`nav-item ${activePage === item.name ? 'active' : ''}`}
            onClick={() => setActivePage(item.name)}
          >
            {item.icon} {item.name}
          </div>
        ))}

        <div className="sidebar-bottom">OpenStack Dataset</div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <h1>{activePage === 'Dashboard' ? 'Dashboard Overview' : activePage}</h1>
            <p>AI-powered log monitoring and anomaly intelligence</p>
          </div>

          <span className="status">● System Monitoring</span>
        </header>

        {error && <p className="error-message">{error}</p>}

        {activePage === 'Dashboard' && (
          <>
            <section className="filter-section">
              <label>Filter by Service</label>

              <select
                value={selectedService}
                onChange={event => setSelectedService(event.target.value)}
              >
                <option value="all">All Services</option>

                {serviceNames.map(service => (
                  <option key={service} value={service}>{service}</option>
                ))}
              </select>
            </section>

            <section className="metrics-grid">
              {[
                { title: 'Total Logs', value: totalLogs, icon: '📋' },
                { title: 'Errors', value: totalErrors, icon: '🔴' },
                { title: 'Warnings', value: totalWarnings, icon: '⚠️' },
                { title: 'Anomalies', value: filteredAnomalies.length, icon: '📡' }
              ].map(item => (
                <div className="metric-card" key={item.title}>
                  <div className="metric-top">
                    <span>{item.title}</span>
                    <span>{item.icon}</span>
                  </div>
                  <h2>{item.value}</h2>
                  <p>From JSON data</p>
                </div>
              ))}
            </section>

            <section className="content-grid">
              <TrendChart
                title="Total Log Volume"
                data={filteredMetrics}
                field="total"
                color="#38bdf8"
              />

              <TrendChart
                title="Error Count Trend"
                data={filteredMetrics}
                field="error_count"
                color="#ef4444"
              />

              <TrendChart
                title="Warning Count Trend"
                data={filteredMetrics}
                field="warning_count"
                color="#f59e0b"
              />
            </section>

            <section className="panel service-panel">
              <div className="panel-heading">
                <div>
                  <h3>Top Affected Services</h3>
                  <p>Based on metrics.json</p>
                </div>
              </div>

              {filteredMetrics.length === 0
                ? <p>No service data available.</p>
                : filteredMetrics.map((item, index) => (
                    <div className="service-item" key={index}>
                      <div className="service-info">
                        <span>{item.service || 'All Services'}</span>
                        <strong>{item.total}</strong>
                      </div>
                    </div>
                  ))
              }
            </section>

            <footer>LogPulse · OpenStack Log Monitoring · Module 1D</footer>
          </>
        )}

        {activePage === 'Log Explorer' && (
          <section className="panel explorer-panel">
            <div className="panel-heading">
              <div>
                <h3>Log Explorer</h3>
                <p>Explore structured OpenStack log records</p>
              </div>
              <span className="small-tag">{filteredLogRows.length} Records</span>
            </div>

            <div className="explorer-controls">
              <input
                type="text"
                placeholder="Search logs, messages or services..."
                value={searchText}
                onChange={event => setSearchText(event.target.value)}
              />

              <select
                value={levelFilter}
                onChange={event => setLevelFilter(event.target.value)}
              >
                <option value="all">All Levels</option>
                <option value="INFO">INFO</option>
                <option value="WARNING">WARNING</option>
                <option value="ERROR">ERROR</option>
                <option value="DEBUG">DEBUG</option>
                <option value="CRITICAL">CRITICAL</option>
              </select>
            </div>

            <div className="table-wrapper">
              <table>
                <thead>
                  <tr>
                    <th>Line ID</th>
                    <th>Date</th>
                    <th>Level</th>
                    <th>Component</th>
                    <th>Log Message</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredLogRows.slice(0, 100).map((log, index) => (
                    <tr key={index}>
                      <td>{getValue(log, ['LineId', 'Line ID'])}</td>
                      <td>{getValue(log, ['Date', 'Time'])}</td>
                      <td>
                        <span className="log-level">
                          {getValue(log, ['Level'])}
                        </span>
                      </td>
                      <td>{getValue(log, ['Component', 'Service'])}</td>
                      <td>{getValue(log, ['Content', 'Message'])}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {filteredLogRows.length === 0 && (
                <p className="empty-state">No matching logs found.</p>
              )}
            </div>

            <p className="table-note">
              Showing up to 100 matching records.
            </p>
          </section>
        )}

        {activePage === 'Anomalies' && (
          <section className="panel anomaly-panel">
            <div className="panel-heading">
              <div>
                <h3>Anomaly Detection Results</h3>
                <p>Detection results from anomalies.json</p>
              </div>
              <span className="small-tag">
                {filteredAnomalies.length} Alerts
              </span>
            </div>

            {filteredAnomalies.length === 0 ? (
              <div className="empty-state">
                <h3>No anomalies detected</h3>
                <p>No anomaly records are available.</p>
              </div>
            ) : (
              filteredAnomalies.map(item => (
                <div className="anomaly-item" key={item.anomaly_id}>
                  <div className="anomaly-header">
                    <div>
                      <strong>{item.anomaly_id}</strong>
                      <span className={`severity ${item.severity}`}>
                        {item.severity.toUpperCase()}
                      </span>
                    </div>
                    <strong>Score: {(item.score * 100).toFixed(0)}%</strong>
                  </div>

                  <h4>{item.summary}</h4>
                  <p>Service: {item.service || 'Whole system'}</p>
                  <p>Start: {new Date(item.window_start).toLocaleString()}</p>
                  <p>End: {new Date(item.window_end).toLocaleString()}</p>

                  <h4>Detection Signals</h4>

                  {item.signals?.map((signal, index) => (
                    <div className="signal-card" key={index}>
                      <strong>{signal.signal.replaceAll('_', ' ').toUpperCase()}</strong>
                      <p>Observed: {signal.observed}</p>
                      <p>Baseline Mean: {signal.baseline_mean}</p>
                      <p>Standard Deviation: {signal.baseline_std}</p>
                      <p>Z-Score: {signal.z_score}</p>
                    </div>
                  ))}

                  <h4>Log Evidence</h4>

                  {item.evidence?.map((evidence, index) => (
                    <div className="evidence-card" key={index}>
                      <p><strong>Level:</strong> {evidence.level}</p>
                      <p><strong>Service:</strong> {evidence.service}</p>
                      <p><strong>Message:</strong> {evidence.message}</p>
                      <small>{new Date(evidence.timestamp).toLocaleString()}</small>
                    </div>
                  ))}
                </div>
              ))
            )}
          </section>
        )}

        {activePage === 'Services' && (
          <section className="panel service-panel">
            <div className="panel-heading">
              <div>
                <h3>OpenStack Services</h3>
                <p>Log activity grouped by service component</p>
              </div>
              <span className="small-tag">
                {sortedServices.length} Services
              </span>
            </div>

            {sortedServices.map(service => (
              <div className="service-item" key={service.name}>
                <div className="service-info">
                  <span>{service.name}</span>
                  <strong>{service.count} Logs</strong>
                </div>

                <div className="progress-track">
                  <div
                    className="progress-fill"
                    style={{
                      width: `${(service.count / (sortedServices[0]?.count || 1)) * 100}%`
                    }}
                  />
                </div>

                <button
                  className="view-logs-button"
                  onClick={() => {
                    setSelectedService(service.name)
                    setActivePage('Log Explorer')
                  }}
                >
                  View Logs
                </button>
              </div>
            ))}

            {sortedServices.length === 0 && (
              <p>No service records available.</p>
            )}
          </section>
        )}

      </main>
    </div>
  )
}

export default App
