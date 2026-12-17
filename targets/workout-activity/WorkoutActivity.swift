import ActivityKit
import SwiftUI
import WidgetKit

// Cores e fontes do guia de marca (fundo preto, verde só como acento, DM Mono nos números).
private let green = Color(red: 0x3D / 255, green: 0xFF / 255, blue: 0x5C / 255)
private let muted = Color(white: 0.53)

private func mono(_ size: CGFloat, medium: Bool = false) -> Font {
  .custom(medium ? "DMMono-Medium" : "DMMono-Regular", size: size)
}
private func sans(_ size: CGFloat) -> Font { .custom("DMSans-Medium", size: size) }

private func date(_ s: Double?) -> Date? { s.map { Date(timeIntervalSince1970: $0) } }

/// Descanso em andamento (com fim no futuro). Passado o fim, o banner mostra "DESCANSO ACABOU" mesmo sem push.
private func resting(_ st: GrytWorkoutAttributes.ContentState, stale: Bool) -> (Date, Date)? {
  guard st.phase == "rest", !stale, let a = date(st.restStart), let b = date(st.restEnd), b > Date() else { return nil }
  return (a, b)
}

private func label(_ st: GrytWorkoutAttributes.ContentState, stale: Bool) -> String {
  if resting(st, stale: stale) != nil { return "DESCANSO" }
  if st.phase == "set" { return "AGORA" }
  return "DESCANSO ACABOU"
}

/// Rótulo curto o bastante para o topo da ilha aberta, ao lado da câmera.
private func shortLabel(_ st: GrytWorkoutAttributes.ContentState, stale: Bool) -> Bool {
  label(st, stale: stale) != "DESCANSO ACABOU"
}

struct Wordmark: View {
  var size: CGFloat = 18
  var body: some View {
    (Text("GR") + Text("Y").foregroundColor(green) + Text("T"))
      .font(.custom("BebasNeue-Regular", size: size))
      .foregroundColor(.white)
      .kerning(1)
  }
}

struct Countdown: View {
  let range: (Date, Date)
  var size: CGFloat
  var body: some View {
    Text(timerInterval: range.0...range.1, countsDown: true)
      .font(mono(size, medium: true))
      .monospacedDigit()
      .foregroundColor(.white)
  }
}

struct ExerciseLines: View {
  let st: GrytWorkoutAttributes.ContentState
  var nameSize: CGFloat = 15
  var body: some View {
    VStack(alignment: .leading, spacing: 2) {
      Text(st.exercise).font(sans(nameSize)).foregroundColor(.white).lineLimit(1)
      (Text(st.setLabel + " · ").foregroundColor(muted) + Text(st.load).foregroundColor(.white))
        .font(mono(13))
        .lineLimit(1)
    }
  }
}

/// Banner completo: tela bloqueada e ilha aberta.
struct BannerView: View {
  let attrs: GrytWorkoutAttributes
  let st: GrytWorkoutAttributes.ContentState
  let stale: Bool
  /// Ilha aberta: menos altura (rótulo e logo vão no topo, ao lado da câmera; sem PRÓXIMO; contagem menor).
  var compact = false

  var body: some View {
    let rest = resting(st, stale: stale)
    VStack(alignment: .leading, spacing: 0) {
      if !compact {
        HStack {
          Text(label(st, stale: stale)).font(mono(11)).kerning(2).foregroundColor(green)
          Spacer()
          Wordmark()
        }
      } else if !shortLabel(st, stale: stale) {
        // "DESCANSO ACABOU" não cabe ao lado da câmera: vai aqui, acima do exercício.
        Text(label(st, stale: stale)).font(mono(11)).kerning(2).foregroundColor(green)
      }
      if let rest {
        Countdown(range: rest, size: compact ? 28 : 32)
        ProgressView(timerInterval: rest.0...rest.1, countsDown: false, label: { EmptyView() }, currentValueLabel: { EmptyView() })
          .progressViewStyle(.linear)
          .tint(green)
          .padding(.top, 4)
          .padding(.bottom, compact ? 6 : 8)
        if !compact {
          Text("PRÓXIMO").font(mono(11)).kerning(2).foregroundColor(muted)
        }
        ExerciseLines(st: st).padding(.top, compact ? 0 : 2)
      } else {
        ExerciseLines(st: st, nameSize: compact ? 16 : 18).padding(.top, compact ? 4 : 6)
        HStack {
          Text("TREINO").font(mono(11)).kerning(2).foregroundColor(muted)
          Spacer()
          Text(Date(timeIntervalSince1970: attrs.workoutStart), style: .timer)
            .font(mono(15))
            .monospacedDigit()
            .multilineTextAlignment(.trailing)
            .foregroundColor(.white)
        }
        .padding(.top, compact ? 6 : 10)
      }
    }
  }
}


// ---------- Corrida pelo celular (phase "run") ----------

private func isRun(_ st: GrytWorkoutAttributes.ContentState) -> Bool { st.phase == "run" }

/// Etapa por tempo: contagem regressiva do próprio sistema até runEnd.
private func runCountdown(_ st: GrytWorkoutAttributes.ContentState) -> ClosedRange<Date>? {
  guard st.runPaused != true, let e = date(st.runEnd), e > Date() else { return nil }
  return Date()...e
}

struct RunBig: View {
  let st: GrytWorkoutAttributes.ContentState
  var size: CGFloat
  var color: Color = .white
  var body: some View {
    if let r = runCountdown(st) {
      Text(timerInterval: r, countsDown: true)
        .font(mono(size, medium: true))
        .monospacedDigit()
        .foregroundColor(color)
    } else {
      Text(st.runBig ?? "")
        .font(mono(size, medium: true))
        .monospacedDigit()
        .foregroundColor(color)
        .lineLimit(1)
    }
  }
}

struct RunBannerView: View {
  let st: GrytWorkoutAttributes.ContentState
  /// Ilha aberta: sem a linha PRÓXIMA.
  var compact = false

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      if !compact {
        HStack {
          Text(st.runLabel ?? "").font(mono(11)).kerning(2).foregroundColor(green).lineLimit(1)
          Spacer()
          Wordmark()
        }
      }
      HStack(alignment: .bottom) {
        RunBig(st: st, size: compact ? 28 : 32)
        Spacer()
        VStack(alignment: .trailing, spacing: 0) {
          Text(st.runMetricLabel ?? "").font(mono(11)).kerning(2).foregroundColor(muted)
          Text(st.runMetric ?? "—")
            .font(mono(20, medium: true))
            .monospacedDigit()
            .foregroundColor(st.runInTarget == true ? green : .white)
        }
      }
      .padding(.top, 2)
      Group {
        // Etapa por tempo: a barra anda sozinha junto com a contagem; por distância, o valor que o app manda.
        if st.runPaused != true, let a = date(st.runStart), let b = date(st.runEnd), b > a {
          ProgressView(timerInterval: a...b, countsDown: false, label: { EmptyView() }, currentValueLabel: { EmptyView() })
        } else {
          ProgressView(value: min(1, max(0, st.runProgress ?? 0)))
        }
      }
        .progressViewStyle(.linear)
        .tint(green)
        .padding(.top, 4)
        .padding(.bottom, compact ? 6 : 8)
      if let line = st.runLine, !line.isEmpty {
        Text(line).font(mono(13)).foregroundColor(muted).lineLimit(1)
      }
      if !compact, let next = st.runNext, !next.isEmpty {
        (Text("PRÓXIMA ").foregroundColor(muted) + Text(next).foregroundColor(.white))
          .font(mono(13))
          .lineLimit(1)
          .padding(.top, 2)
      }
    }
  }
}

struct WorkoutActivityWidget: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: GrytWorkoutAttributes.self) { context in
      Group {
        if isRun(context.state) {
          RunBannerView(st: context.state)
        } else {
          BannerView(attrs: context.attributes, st: context.state, stale: context.isStale)
        }
      }
        .padding(.horizontal, 20)
        .padding(.vertical, 18)
        .activityBackgroundTint(.black)
        .activitySystemActionForegroundColor(.white)
    } dynamicIsland: { context in
      let st = context.state
      let rest = resting(st, stale: context.isStale)
      return DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          Text(isRun(st) ? (st.runLabel ?? "") : shortLabel(st, stale: context.isStale) ? label(st, stale: context.isStale) : "")
            .font(mono(11)).kerning(2).foregroundColor(green)
            .lineLimit(1)
            .padding(.leading, 12)
            .padding(.top, 6)
        }
        DynamicIslandExpandedRegion(.trailing) {
          Wordmark().padding(.trailing, 12).padding(.top, 4)
        }
        DynamicIslandExpandedRegion(.bottom) {
          if isRun(st) {
            RunBannerView(st: st, compact: true).padding(.horizontal, 4)
          } else {
            BannerView(attrs: context.attributes, st: st, stale: context.isStale, compact: true)
              .padding(.horizontal, 4)
          }
        }
      } compactLeading: {
        if isRun(st) {
          Text(st.runLabel ?? "").font(mono(12)).foregroundColor(.white).lineLimit(1).frame(maxWidth: 100, alignment: .leading)
        } else if rest != nil {
          Wordmark(size: 16)
        } else {
          Text(st.exercise).font(sans(13)).foregroundColor(.white).lineLimit(1).frame(maxWidth: 90, alignment: .leading)
        }
      } compactTrailing: {
        if isRun(st) {
          RunBig(st: st, size: 14, color: green)
            .multilineTextAlignment(.center)
            .frame(width: 52)
        } else if let rest {
          // O texto do timer reserva largura para "0:00:00": centraliza numa largura fixa para não ficar torto na ilha.
          Text(timerInterval: rest.0...rest.1, countsDown: true)
            .font(mono(14, medium: true))
            .monospacedDigit()
            .multilineTextAlignment(.center)
            .foregroundColor(green)
            .frame(width: 44)
        } else {
          Text(st.short).font(mono(14, medium: true)).foregroundColor(.white)
        }
      } minimal: {
        if isRun(st) {
          Wordmark(size: 13)
        } else if let rest {
          Text(timerInterval: rest.0...rest.1, countsDown: true)
            .font(mono(11, medium: true))
            .monospacedDigit()
            .multilineTextAlignment(.center)
            .foregroundColor(green)
            .frame(width: 34)
        } else {
          Wordmark(size: 13)
        }
      }
      .keylineTint(green)
    }
  }
}

@main
struct GrytWidgets: WidgetBundle {
  var body: some Widget {
    WorkoutActivityWidget()
  }
}
