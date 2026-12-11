import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemText from '@mui/material/ListItemText';
import type { Theme } from '@mui/material/styles';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useId } from 'react';
import type { TextBlock } from '@/api/textBlocks';
import { useCatalogs } from '@/data/catalogContext';
import { useTextBlockPicker } from '@/pages/dashboard/widgets/shared/textBlockPicker';

type Props = {
  onPick: (b: TextBlock) => void;
  onCancel: () => void;
};

// As TextBlockPicker; fills a phone's screen.
function TextBlockPickerMUI({ onPick, onCancel }: Props) {
  const id = useId();
  const listId = `${id}-list`;
  const optionId = (i: number) => `${id}-${i}`;
  const phone = useMediaQuery((theme: Theme) => theme.breakpoints.down('sm'));
  const picker = useTextBlockPicker(onPick);
  const typeName = new Map(useCatalogs().logbookTypes.items.map((t) => [t.id, t.name]));

  return (
    <Dialog
      open
      onClose={onCancel}
      aria-labelledby={`${id}-title`}
      fullWidth
      fullScreen={phone}
      maxWidth="sm"
      // The filter takes the focus; returning it is the form's.
      disableRestoreFocus
    >
      <DialogTitle id={`${id}-title`}>Insert text block</DialogTitle>
      <DialogContent dividers>
        <TextField
          size="small"
          fullWidth
          type="search"
          placeholder="Filter by name or text…"
          value={picker.query}
          onChange={(e) => picker.search(e.target.value)}
          onKeyDown={picker.onKeyDown}
          autoFocus
          autoComplete="off"
          slotProps={{
            htmlInput: {
              role: 'combobox',
              'aria-label': 'Filter text blocks',
              'aria-expanded': true,
              'aria-controls': listId,
              'aria-autocomplete': 'list',
              'aria-activedescendant':
                picker.matches.length > 0 ? optionId(picker.activeIndex) : undefined,
            },
          }}
        />
        {picker.error && (
          <Alert severity="error" sx={{ mt: 1 }}>
            {picker.error}
          </Alert>
        )}
        {picker.loading ? (
          <CircularProgress size={24} sx={{ display: 'block', mx: 'auto', mt: 2 }} />
        ) : picker.matches.length === 0 ? (
          <Typography color="text.secondary" variant="body2" sx={{ mt: 2 }}>
            {picker.empty
              ? 'No text blocks yet. They are managed on the desktop under Admin → Text Blocks.'
              : 'No text block matches.'}
          </Typography>
        ) : (
          <List id={listId} role="listbox" aria-label="Text blocks" dense>
            {picker.matches.map((b, i) => {
              const type = b.logbook_type_id ? typeName.get(b.logbook_type_id) : undefined;
              return (
                <ListItemButton
                  key={b.id}
                  id={optionId(i)}
                  role="option"
                  aria-selected={i === picker.activeIndex}
                  selected={i === picker.activeIndex}
                  onClick={() => onPick(b)}
                >
                  <ListItemText
                    primary={type ? `${b.name} · ${type}` : b.name}
                    secondary={b.text}
                    slotProps={{
                      secondary: {
                        sx: {
                          display: '-webkit-box',
                          overflow: 'hidden',
                          whiteSpace: 'pre-line',
                          WebkitBoxOrient: 'vertical',
                          WebkitLineClamp: 2,
                        },
                      },
                    }}
                  />
                </ListItemButton>
              );
            })}
          </List>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onCancel}>Cancel</Button>
      </DialogActions>
    </Dialog>
  );
}

export default TextBlockPickerMUI;
