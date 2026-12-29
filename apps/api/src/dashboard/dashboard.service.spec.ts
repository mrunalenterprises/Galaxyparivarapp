import { DashboardService } from './dashboard.service';

describe('DashboardService', () => {
  const query = jest.fn();
  const service = new DashboardService({ query } as any);
  beforeEach(() => query.mockReset());

  it('returns separated society dashboard aggregates', async () => {
    query
      .mockResolvedValueOnce({ rows: [{ activeWings: 2, activeFlats: 40 }] })
      .mockResolvedValueOnce({ rows: [{ activeMembers: 35, pendingMemberships: 1, activeMemberships: 32 }] })
      .mockResolvedValueOnce({ rows: [{ publishedEvents: 3, draftEvents: 1, completedEvents: 2 }] })
      .mockResolvedValueOnce({ rows: [{ totalDue: '4000.00', totalPaid: '2500.00', totalOutstanding: '1500.00' }] })
      .mockResolvedValueOnce({ rows: [{ openFeedback: 2, publishedNotices: 4 }] });
    const result = await service.admin('society-1');
    expect(result.property.activeFlats).toBe(40);
    expect(result.people.pendingMemberships).toBe(1);
    expect(result.events.publishedEvents).toBe(3);
    expect(result.finance.totalOutstanding).toBe('1500.00');
    expect(result.community.publishedNotices).toBe(4);
    expect(query).toHaveBeenCalledTimes(5);
    for (const call of query.mock.calls) expect(call[1]).toEqual(['society-1']);
  });

  it('returns the signed-in user personal summary', async () => {
    query.mockResolvedValueOnce({ rows: [{ unreadNotifications: 2, mySubmissions: 1 }] });
    const result = await service.member('society-1', 'user-1');
    expect(result.unreadNotifications).toBe(2);
    expect(result.mySubmissions).toBe(1);
    expect(query).toHaveBeenCalledWith(expect.any(String), ['society-1', 'user-1']);
  });
});
