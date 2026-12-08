import { describe, it, expect } from 'vitest';
import { sanitizeTicketAttachmentUrl } from './url';

describe('sanitizeTicketAttachmentUrl', () => {
  it('accepts local ticket upload routes only', () => {
    expect(sanitizeTicketAttachmentUrl('/uploads/tickets/shot-1.webp')).toBe('/uploads/tickets/shot-1.webp');
    expect(sanitizeTicketAttachmentUrl('/api/uploads/tickets/shot_2.png')).toBe('/api/uploads/tickets/shot_2.png');
  });

  it('rejects external URLs, other /api or /uploads paths, query smuggling, and traversal', () => {
    expect(sanitizeTicketAttachmentUrl('https://cdn.vaultscope.de/ok.png')).toBeNull();
    expect(sanitizeTicketAttachmentUrl('http://localhost:3000/uploads/tickets/ok.png')).toBeNull();
    expect(sanitizeTicketAttachmentUrl('/api/admin/staff')).toBeNull();
    expect(sanitizeTicketAttachmentUrl('/uploads/media/avatar.webp')).toBeNull();
    expect(sanitizeTicketAttachmentUrl('/uploads/tickets/../secret.png')).toBeNull();
    expect(sanitizeTicketAttachmentUrl('/uploads/tickets/a.png?redirect=https://evil.com')).toBeNull();
    expect(sanitizeTicketAttachmentUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizeTicketAttachmentUrl('//evil.com/uploads/tickets/a.png')).toBeNull();
  });
});
