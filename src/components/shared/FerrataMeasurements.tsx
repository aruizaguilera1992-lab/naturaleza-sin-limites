import { ParticipantMeasurements, type ParticipantMeasurementsProps } from './ParticipantMeasurements';

export function FerrataMeasurements(props: Omit<ParticipantMeasurementsProps, 'canyoning'>) {
  return <ParticipantMeasurements {...props} />;
}