import React from 'react';
import { Popup } from '../ui/Popup';

interface LogoutDialogProps {
  open: boolean;
  onCancel: () => void;
  onLogout: () => void;
}

export const LogoutDialog: React.FC<LogoutDialogProps> = ({ open, onCancel, onLogout }) => (
  <Popup open={open} onClose={onCancel} title="Log out of Nivaro?" text="You can log back in at any time.">
    <button type="button" className="font-semibold" onClick={() => { onCancel(); onLogout(); }}>
      Log out
    </button>
    <button type="button" onClick={onCancel} autoFocus>
      Cancel
    </button>
  </Popup>
);
