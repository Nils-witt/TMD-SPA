import Accordion from '@mui/material/Accordion';
import AccordionDetails from '@mui/material/AccordionDetails';
import AccordionSummary from '@mui/material/AccordionSummary';
import Typography from '@mui/material/Typography';
import type { ReactNode } from 'react';
import SymbolIcon from '@/components/symbols/SymbolIcon';

// A page section that folds below its heading, looking like FormSectionMUI.
function CollapsibleSectionMUI({
  id,
  title,
  defaultExpanded,
  children,
}: {
  id: string;
  title: ReactNode;
  defaultExpanded?: boolean;
  children: ReactNode;
}) {
  return (
    <Accordion
      disableGutters
      elevation={0}
      square
      defaultExpanded={defaultExpanded}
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
