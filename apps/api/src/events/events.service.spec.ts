import { ConflictException, NotFoundException } from '@nestjs/common';
import { Pool } from 'pg';
import { EventsService } from './events.service';

describe('EventsService', () => {
  let service: EventsService;
  let client: { query: jest.Mock; release: jest.Mock };
  let pool: { connect: jest.Mock; query: jest.Mock };

  beforeEach(() => {
    client = { query: jest.fn(), release: jest.fn() };
    pool = { connect: jest.fn().mockResolvedValue(client), query: jest.fn() };
    service = new EventsService(pool as unknown as Pool, { sendToSociety: jest.fn() } as never);
  });

  it('creates a draft event with per-flat contribution and audit log', async () => {
    client.query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ id: 'event-1', title: 'Ganesh Pooja', status: 'draft' }] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });

    const event = await service.create('society-1', 'user-1', {
      title: ' Ganesh Pooja ', eventType: 'pooja', eventDate: '2027-09-10',
      contributionPerFlat: 500,
    });

    expect(event.id).toBe('event-1');
    expect(client.query).toHaveBeenNthCalledWith(2,
      expect.stringContaining('INSERT INTO society_events'),
      ['society-1', 'Ganesh Pooja', null, 'pooja', '2027-09-10', null, null, 500, 'all_members', 'user-1']);
    expect(client.query).toHaveBeenLastCalledWith('COMMIT');
    expect(client.release).toHaveBeenCalled();
  });

  it('rejects an end time that is not later than the start time', async () => {
    await expect(service.create('society-1', 'user-1', {
      title: 'Meeting', eventType: 'meeting', eventDate: '2027-09-10',
      startsAt: '18:00', endsAt: '17:00', contributionPerFlat: 0,
    })).rejects.toBeInstanceOf(ConflictException);
    expect(pool.connect).not.toHaveBeenCalled();
  });

  it('publishes an event and snapshots active flats and approved members', async () => {
    client.query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ id: 'event-1', contributionPerFlat: '500', participationScope: 'all_members' }] })
      .mockResolvedValueOnce({ rowCount: 12, rows: [] })
      .mockResolvedValueOnce({ rowCount: 24, rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });

    const result = await service.publish('society-1', 'event-1', 'user-1');

    expect(result).toEqual({
      eventId: 'event-1', status: 'published',
      flatContributionRecords: 12, memberParticipationRecords: 24,
    });
    expect(client.query).toHaveBeenNthCalledWith(3,
      expect.stringContaining('INSERT INTO event_flat_contributions'),
      ['event-1', '500', 'society-1']);
    expect(client.query).toHaveBeenNthCalledWith(4,
      expect.stringContaining("fm.status = 'active'"),
      ['event-1', 'society-1']);
    expect(client.query).toHaveBeenLastCalledWith('COMMIT');
  });

  it('does not publish an event outside the society or one that is not a draft', async () => {
    client.query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });

    await expect(service.publish('society-1', 'foreign-event', 'user-1'))
      .rejects.toBeInstanceOf(NotFoundException);
    expect(client.query).toHaveBeenCalledWith('ROLLBACK');
    expect(client.release).toHaveBeenCalled();
  });
});
