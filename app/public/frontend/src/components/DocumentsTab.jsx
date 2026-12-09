import { useState, useEffect } from 'react'
import { fetchDocuments, createDocument, deleteDocument, downloadDocument } from '../api/documents'
import { formatACFDate } from '../utils/date'
import { ErrorMessage, LoadingIndicator } from './StatusMessages'
import { useConfirmDialog } from './ConfirmDialog'
import '../css/DocumentsTab.css'

function DocumentTab({ authHeader }) {
  const { confirm, dialog: confirmDialog } = useConfirmDialog()
  const [documents, setDocuments] = useState([])
  const [showUploadForm, setShowUploadForm] = useState(false)
  const [uploadName, setUploadName] = useState('')
  const [uploadFile, setUploadFile] = useState(null)
  const [uploadMessage, setUploadMessage] = useState('')
  const [uploadError, setUploadError] = useState('')
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [busy, setBusy] = useState(null)

  useEffect(() => {
    const previousTitle = window.document.title
    window.document.title = 'Dokument – Fenix medlemsportal'
    return () => { window.document.title = previousTitle }
  }, [])

  useEffect(() => {
    let active = true
    fetchDocuments(authHeader)
      .then(data => {
        if (active) setDocuments(data)
      })
      .catch(err => {
        if (active) setLoadError(err.message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [authHeader])

  async function handleUploadSubmit(event) {
    event.preventDefault()
    const form = event.currentTarget
    setUploadError('')
    setUploadMessage('')
    if (!uploadName.trim() || !uploadFile) {
      setUploadError('Ange ett filnamn och välj en fil.')
      return
    }

    setBusy('upload')
    try {
      const document = await createDocument(authHeader, uploadName, uploadFile)
      setDocuments(current => [document, ...current])
      setUploadMessage('Dokumentet har laddats upp.')
      setUploadName('')
      setUploadFile(null)
      form.reset()
      setShowUploadForm(false)
    } catch (err) {
      setUploadError(err.message)
    } finally {
      setBusy(null)
    }
  }

  async function handleDelete(document) {
    const confirmed = await confirm({
      title: 'Ta bort dokument?',
      message: `Vill du ta bort "${document.file_name || document.title}"?`,
      confirmLabel: 'Ta bort dokument',
      danger: true
    })
    if (!confirmed) return

    setBusy(document.id)
    setLoadError('')
    try {
      await deleteDocument(authHeader, document.id)
      setDocuments(current => current.filter(item => item.id !== document.id))
    } catch (err) {
      setLoadError(err.message)
    } finally {
      setBusy(null)
    }
  }

  async function handleDownload(document) {
    setLoadError('')
    setBusy(`download-${document.id}`)
    try {
      const result = await downloadDocument(authHeader, document)
      if (typeof result === 'string') {
        window.open(result, '_blank', 'noopener,noreferrer')
        return
      }
      const url = URL.createObjectURL(result.blob)
      const link = window.document.createElement('a')
      link.href = url
      link.download = result.fileName
      window.document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
    } catch (err) {
      setLoadError(err.message)
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      {confirmDialog}
      <div className="documents-tab">
        <div className="tab-header">
          <div>
            <h2>Dokument</h2>
            <p>Alla medlemmar kan se dokumenten. Du kan bara ta bort dina egna.</p>
          </div>
          <button type="button" onClick={() => setShowUploadForm(open => !open)}>
            {showUploadForm ? 'Avbryt' : '+ Ladda upp dokument'}
          </button>
        </div>

        <ErrorMessage>{loadError}</ErrorMessage>
        {uploadMessage && <p className="document-success" role="status">{uploadMessage}</p>}

        {showUploadForm && (
          <form onSubmit={handleUploadSubmit} className="upload-form" noValidate>
            <h3>Ladda upp ett dokument</h3>
            <div className="form-group">
              <label htmlFor="document-name">Dokumentnamn *</label>
              <input
                id="document-name"
                type="text"
                value={uploadName}
                maxLength={200}
                onChange={event => setUploadName(event.target.value)}
                placeholder="t.ex. Mötesanteckningar"
                required
              />
            </div>
            <div className="form-group">
              <label htmlFor="document-file">Fil * (max 10 MB)</label>
              <div className="document-file-picker">
                <input
                  id="document-file"
                  className="document-file-input"
                  type="file"
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.jpg,.jpeg,.png,.webp"
                  onChange={event => setUploadFile(event.target.files?.[0] || null)}
                  aria-describedby="document-file-name"
                  required
                />
                <label htmlFor="document-file" aria-hidden="true" className="document-file-button">Välj fil</label>
                <span id="document-file-name" aria-live="polite">{uploadFile?.name || 'Ingen fil vald'}</span>
              </div>
            </div>
            <ErrorMessage>{uploadError}</ErrorMessage>
            <button type="submit" disabled={busy !== null}>
              {busy === 'upload' ? 'Laddar upp…' : 'Ladda upp'}
            </button>
          </form>
        )}

        <div className="document-list">
          {loading ? (
            <LoadingIndicator />
          ) : !loadError && documents.length === 0 ? (
            <p>Inga dokument har laddats upp ännu.</p>
          ) : !loadError ? (
            <table>
              <thead>
                <tr>
                  <th>Dokument</th>
                  <th>Uppladdad av</th>
                  <th>Datum</th>
                  <th>Åtgärd</th>
                </tr>
              </thead>
              <tbody>
                {documents.map(document => (
                  <tr key={document.id}>
                    <td>{document.file_name || document.title || 'Namnlöst dokument'}</td>
                    <td>{document.uploaded_name}</td>
                    <td>{formatACFDate(document.upload_date)}</td>
                    <td>
                      <div className="document-actions">
                        {document.downloadable ? (
                          <button
                            type="button"
                            disabled={busy !== null}
                            onClick={() => handleDownload(document)}
                          >
                            {busy === `download-${document.id}` ? 'Hämtar…' : 'Ladda ner'}
                          </button>
                        ) : (
                          <span className="document-unavailable">Filen saknas</span>
                        )}
                        {document.can_delete && (
                          <button
                            type="button"
                            className="document-delete"
                            disabled={busy !== null}
                            onClick={() => handleDelete(document)}
                          >
                            {busy === document.id ? 'Tar bort…' : 'Ta bort'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}
        </div>
      </div>
    </>
  )
}

export default DocumentTab
