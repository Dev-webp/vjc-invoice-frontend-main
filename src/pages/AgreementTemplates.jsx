import { useEffect, useRef, useState } from "react";
import {
  Alert, Box, Button, CircularProgress, MenuItem, Paper, Stack, Tab, Tabs, TextField, Typography,
} from "@mui/material";
import { call, roleFromToken } from "./agreementApi";

const MAX_PAGES = 10;

function TemplateEditor({ template, onDirtyChange, onSaved }) {
  const [name, setName] = useState(template.name);
  const [pages, setPages] = useState(template.pages || []);
  const [pageIndex, setPageIndex] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const initialState = JSON.stringify({ name: template.name, pages: template.pages || [] });
  const dirty = JSON.stringify({ name, pages }) !== initialState;

  const updateName = (value) => {
    setName(value);
    onDirtyChange(JSON.stringify({ name: value, pages }) !== initialState);
  };
  const updatePage = (value) => {
    const nextPages = pages.map((page, index) => index === pageIndex ? value : page);
    setPages(nextPages);
    onDirtyChange(JSON.stringify({ name, pages: nextPages }) !== initialState);
  };
  const reset = () => {
    setName(template.name);
    setPages(template.pages || []);
    setPageIndex(0);
    setError("");
    onDirtyChange(false);
  };
  const save = async () => {
    setSaving(true);
    setError("");
    try {
      const result = await call(`/templates/${encodeURIComponent(template.service_key)}/content`, {
        method: "PUT",
        body: { name, pages },
      });
      onDirtyChange(false);
      onSaved(result.template);
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Stack spacing={2}>
      {error && <Alert severity="error">{error}</Alert>}
      <TextField
        label="Template name"
        value={name}
        onChange={(event) => updateName(event.target.value)}
        inputProps={{ maxLength: 120 }}
        fullWidth
      />
      <Alert severity="info">
        Keep supported square-bracket placeholders intact when they should be filled automatically, including [client full name],
        [passport number], [customer id], [invoice reference], [blocked account amount], [refund clearing time], [branch address],
        [jurisdiction city] and [agreement date]. Unsupported placeholders are rejected when saving.
        Review a draft preview before generating the final agreement.
      </Alert>
      <Box sx={{ borderBottom: 1, borderColor: "divider" }}>
        <Tabs
          value={pageIndex}
          onChange={(_, value) => setPageIndex(value)}
          variant="scrollable"
          scrollButtons="auto"
          aria-label="Agreement template pages"
        >
          {pages.map((_, index) => <Tab key={index} label={`Page ${index + 1}`} />)}
        </Tabs>
      </Box>
      {pages[pageIndex] !== undefined && (
        <TextField
          label={`Page ${pageIndex + 1} wording`}
          value={pages[pageIndex]}
          onChange={(event) => updatePage(event.target.value)}
          multiline
          minRows={18}
          fullWidth
          inputProps={{ maxLength: 20000, spellCheck: true }}
        />
      )}
      <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
        <Button
          variant="outlined"
          onClick={() => {
            if (!window.confirm("Remove this page from the master template?")) return;
            const nextPages = pages.filter((_, index) => index !== pageIndex);
            setPages(nextPages);
            setPageIndex(Math.max(0, pageIndex - 1));
            onDirtyChange(JSON.stringify({ name, pages: nextPages }) !== initialState);
          }}
          disabled={pages.length <= 1}
        >
          Remove page
        </Button>
        <Button
          variant="outlined"
          onClick={() => {
            const nextPages = [...pages, ""];
            setPages(nextPages);
            setPageIndex(pages.length);
            onDirtyChange(JSON.stringify({ name, pages: nextPages }) !== initialState);
          }}
          disabled={pages.length >= MAX_PAGES}
        >
          Add page
        </Button>
        <Box sx={{ flex: 1 }} />
        <Button variant="outlined" onClick={reset} disabled={saving || !dirty}>
          Discard changes
        </Button>
        <Button variant="contained" onClick={save} disabled={saving || !dirty || !name.trim()}>
          {saving ? "Saving..." : "Save master template"}
        </Button>
      </Stack>
      <Typography variant="caption" color="text.secondary">
        Version {template.version}{template.updated_at ? ` · Last saved ${new Date(template.updated_at).toLocaleString()}` : ""}
      </Typography>
    </Stack>
  );
}

export default function AgreementTemplates() {
  const isAdmin = roleFromToken() === "chairman";
  const dirtyRef = useRef(false);
  const [templates, setTemplates] = useState([]);
  const [templateKey, setTemplateKey] = useState("");
  const [loading, setLoading] = useState(isAdmin);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!isAdmin) return undefined;
    let alive = true;
    call("/templates/editor")
      .then((result) => {
        if (!alive) return;
        const list = result.templates || [];
        setTemplates(list);
        if (list.length) setTemplateKey(list[0].service_key);
      })
      .catch((e) => { if (alive) setError(e.message); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [isAdmin]);

  const selected = templates.find((item) => item.service_key === templateKey);
  const changeTemplate = (event) => {
    if (dirtyRef.current && !window.confirm("Discard unsaved agreement-template changes?")) return;
    dirtyRef.current = false;
    setNotice("");
    setError("");
    setTemplateKey(event.target.value);
  };
  const saved = (updated) => {
    dirtyRef.current = false;
    setTemplates((current) => current.map((item) => (
      item.service_key === updated.service_key ? updated : item
    )));
    setNotice(`Saved as template version ${updated.version}.`);
  };

  if (!isAdmin) {
    return <Alert severity="error">Only Admin can edit master agreement templates.</Alert>;
  }

  return (
    <Box sx={{ maxWidth: 1100, mx: "auto" }}>
      <Typography variant="h5" fontWeight={700} sx={{ mb: 0.5 }}>Agreement master templates</Typography>
      <Typography color="text.secondary" sx={{ mb: 2 }}>
        Edit the standard agreement wording. Changes are versioned and apply to draft previews and agreements generated afterward.
        Already generated or signed PDFs are not changed.
      </Typography>
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {notice && <Alert severity="success" sx={{ mb: 2 }}>{notice}</Alert>}
      {loading ? <CircularProgress size={24} /> : templates.length === 0 ? (
        <Alert severity="info">No editable agreement templates are configured.</Alert>
      ) : (
        <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 } }}>
          <Stack spacing={2}>
            <TextField
              select
              label="Agreement template"
              value={templateKey}
              onChange={changeTemplate}
              fullWidth
            >
              {templates.map((item) => (
                <MenuItem key={item.service_key} value={item.service_key}>
                  {item.name} · {item.service_key}
                </MenuItem>
              ))}
            </TextField>
            {selected && (
              <TemplateEditor
                key={`${selected.service_key}:${selected.version}`}
                template={selected}
                onDirtyChange={(dirty) => { dirtyRef.current = dirty; }}
                onSaved={saved}
              />
            )}
          </Stack>
        </Paper>
      )}
    </Box>
  );
}
