import { OtpRepository } from '../repository/otp.repository';
import { OtpService } from './otp.service';

describe('OTP recipient validation', () => {
  const repository = { issue: jest.fn(), verify: jest.fn() };
  const service = new OtpService(repository as unknown as OtpRepository);
  beforeEach(() => jest.clearAllMocks());
  it('normalizes email before applying shared recipient limits', () => {
    service.issue({ channel: 'email', recipient: ' User@Example.org ' });
    expect(repository.issue).toHaveBeenCalledWith({
      channel: 'email',
      recipient: 'user@example.org',
    });
  });
  it('accepts an international SMS recipient', () => {
    service.issue({ channel: 'sms', recipient: '+15555550123' });
    expect(repository.issue).toHaveBeenCalledTimes(1);
  });
  it.each([
    { channel: 'email' as const, recipient: 'invalid' },
    { channel: 'sms' as const, recipient: '5555550123' },
    { channel: 'sms' as const, recipient: '+0123456789' },
  ])('rejects invalid recipient $recipient', (input) => {
    expect(() => service.issue(input)).toThrow('Invalid OTP recipient');
    expect(repository.issue).not.toHaveBeenCalled();
  });
});
