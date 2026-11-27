import { EventEmitter } from "node:events";
import { EphemeralAppointmentRecord } from "../schemas/appointment";

/**
 * CXVRE Realtime Dispatch Bus
 * Manages zero-dependency in-memory SSE broadcasts for ephemeral encrypted appointments.
 */
class RealtimeEventBus extends EventEmitter {
  private static instance: RealtimeEventBus | null = null;

  private constructor() {
    super();
    // Allow high concurrent connections per process
    this.setMaxListeners(500);
  }

  public static getInstance(): RealtimeEventBus {
    if (!RealtimeEventBus.instance) {
      RealtimeEventBus.instance = new RealtimeEventBus();
    }
    return RealtimeEventBus.instance;
  }

  public publishAppointment(storeId: string, appointment: EphemeralAppointmentRecord): void {
    this.emit(`store:${storeId}:appointment`, appointment);
  }

  public subscribeAppointment(
    storeId: string,
    callback: (appointment: EphemeralAppointmentRecord) => void
  ): () => void {
    const eventName = `store:${storeId}:appointment`;
    this.on(eventName, callback);
    return () => {
      this.off(eventName, callback);
    };
  }

  public publishAcknowledgement(storeId: string, appointmentId: string): void {
    this.emit(`store:${storeId}:ack`, appointmentId);
  }

  public subscribeAcknowledgement(
    storeId: string,
    callback: (appointmentId: string) => void
  ): () => void {
    const eventName = `store:${storeId}:ack`;
    this.on(eventName, callback);
    return () => {
      this.off(eventName, callback);
    };
  }
}

export const realtimeBus = RealtimeEventBus.getInstance();

