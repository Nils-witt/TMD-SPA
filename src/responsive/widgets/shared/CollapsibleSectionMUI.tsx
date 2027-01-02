import Accordion from '@mui/material/Accordion';
import AccordionDetails from '@mui/material/AccordionDetails';
import AccordionSummary from '@mui/material/AccordionSummary';
import Typography from '@mui/material/Typography';
import type { ReactNode } from 'react';
import SymbolIcon from '@/components/symbols/SymbolIcon';

// A page section that folds below its heading, looking like FormSectionMUI.
// Controlled with expanded and onToggle, for a parent that outlives it;
// without them it keeps its own state, starting at defaultExpanded.
function CollapsibleSectionMUI({
  id,
  title,
  defaultExpanded,
  expanded,
  onToggle,
  children,
}: {
  id: string;
  title: ReactNode;
  defaultExpanded?: boolean;
  expanded?: boolean;
  onToggle?: (expanded: boolean) => void;
  children: ReactNode;
}) {
  return (
    <Accordion
      disableGutters
      elevation={0}
      square
      defaultExpanded={defaultExpanded}
      expanded={expanded}
      onChange={(_, next) => onToggle?.(next)}
      // The browser cannot point at an invalid field in a folded section, so a
      // refused submit would look like nothing happened.
      onInvalidCapture={() => onToggle?.(true)}
      slotProps={{ heading: { component: 'h2' } }}
      sx={{ bgcolor: 'transparent', '&::before': { display: 'none' } }}
    >
      <AccordionSummary
        id={`${id}-header`}
        aria-controls={`${id}-content`}
        expandIcon={<SymbolIcon name="expand_more" />}
        sx={{ px: 0, minHeight: 44, '& .MuiAccordionSummary-content': { my: 0 } }}
      >
        <Typography component="span" variant="overline" color="text.secondary">
          {title}
        </Typography>
      </AccordionSummary>
      {/* The top padding keeps the outlined fields' floating labels unclipped. */}
      <AccordionDetails sx={{ px: 0, pt: 1, pb: 1 }}>{children}</AccordionDetails>
    </Accordion>
  );
}

export default CollapsibleSectionMUI;
